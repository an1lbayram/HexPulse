'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const os = require('node:os');
const updaterPath = require.resolve('../../src/core/updater');
const securityPath = require.resolve('../../src/core/security');
const windowsOs = { ...os, platform: () => 'win32' };

function loadUpdater(spawn, updateProvider = () => {
  throw new Error('No provider updater configured for test.');
}) {
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'node:child_process' && parent?.filename === updaterPath) return { spawn };
    if (request === './providers' && parent?.filename === updaterPath) return { updateProvider };
    if (request === './logger' && parent?.filename === updaterPath) return { info() {}, warn() {}, error() {} };
    // Run the winget command checks as they run on Windows, whatever the test host is.
    if (request === 'node:os' && parent?.filename === securityPath) return windowsOs;
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[updaterPath];
    delete require.cache[securityPath];
    return require(updaterPath);
  } finally {
    Module._load = originalLoad;
  }
}

test('update batch reports successful and failed packages and progress', async () => {
  const started = [];
  const spawn = (command, args) => {
    started.push({ command, args });
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    process.nextTick(() => {
      if (args[2] === 'Vendor.Works') child.stdout.emit('data', Buffer.from('Downloading 42%'));
      if (args[2] === 'Vendor.Fails') child.stderr.emit('data', Buffer.from('Install failed'));
      child.emit('close', args[2] === 'Vendor.Fails' ? 1 : 0);
    });
    return child;
  };
  const { updateTools } = loadUpdater(spawn);
  const progress = [];
  const result = await updateTools(['winget:Vendor.Works', 'winget:Vendor.Fails'], {
    candidates: [
      { id: 'winget:Vendor.Works', packageId: 'Vendor.Works', name: 'Works App', provider: 'winget' },
      { id: 'winget:Vendor.Fails', packageId: 'Vendor.Fails', name: 'Fails App', provider: 'winget' },
    ],
    onProgress: (event) => progress.push(event),
  });

  assert.deepEqual([result.succeeded, result.failed], [1, 1]);
  assert.equal(result.results[0].success, true);
  assert.match(result.errors[0].error, /Install failed/);
  assert.equal(started.length, 2);
  assert.equal(started[0].command, 'winget.exe');
  assert.ok(progress.some((event) => event.phase === 'update-complete' && event.failed === 1));
  assert.ok(progress.some((event) => (
    event.phase === 'update-start'
    && event.packageName === 'Works App'
    && event.current === 1
    && event.completed === 0
    && event.total === 2
  )));
  assert.ok(progress.some((event) => event.phase === 'update' && event.packagePercent === 42));
  assert.ok(progress.some((event) => (
    event.phase === 'update-item-complete'
    && event.packageName === 'Works App'
    && event.completed === 1
    && event.success
  )));
});

test('update batch rejects IDs not present in the scan before launching commands', async () => {
  let launches = 0;
  const { updateTools } = loadUpdater(() => { launches += 1; });
  await assert.rejects(
    updateTools(['winget:Unscanned.Product'], { candidates: [{ id: 'winget:Vendor.Product', packageId: 'Vendor.Product', provider: 'winget' }] }),
    /tarama.*bulunmayan/,
  );
  assert.equal(launches, 0);
});

test('update batch dispatches non-winget candidates to their validated provider', async () => {
  const dispatched = [];
  const updateProvider = async (provider, candidate) => {
    dispatched.push({ provider, candidate });
    return { provider, packageId: candidate.packageId, success: true };
  };
  const { updateTools } = loadUpdater(() => {
    throw new Error('Winget must not run for a pip candidate.');
  }, updateProvider);
  const candidate = {
    id: 'pip:requests',
    name: 'requests',
    packageId: 'requests',
    provider: 'pip',
  };

  const result = await updateTools([candidate.id], { candidates: [candidate] });

  assert.equal(result.succeeded, 1);
  assert.deepEqual(dispatched, [{ provider: 'pip', candidate }]);
});

function fakeChild({ onKill } = {}) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = () => {
    if (onKill) onKill();
    process.nextTick(() => child.emit('close', null));
    return true;
  };
  return child;
}

test('winget upgrades run silently and accept package agreements', async () => {
  const started = [];
  const { updateTools } = loadUpdater((command, args) => {
    started.push(args);
    const child = fakeChild();
    process.nextTick(() => child.emit('close', 0));
    return child;
  });
  await updateTools(['winget:Vendor.Product'], {
    candidates: [{ id: 'winget:Vendor.Product', packageId: 'Vendor.Product', provider: 'winget' }],
  });
  assert.deepEqual(started[0], [
    'upgrade', '--id', 'Vendor.Product', '--exact', '--silent',
    '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity',
  ]);
});

test('winget "no applicable update" exit code counts as already current', async () => {
  const { updateTools } = loadUpdater(() => {
    const child = fakeChild();
    process.nextTick(() => child.emit('close', 0x8A15002B - 0x100000000));
    return child;
  });
  const result = await updateTools(['winget:Vendor.Product'], {
    candidates: [{ id: 'winget:Vendor.Product', packageId: 'Vendor.Product', provider: 'winget' }],
  });
  assert.equal(result.succeeded, 1);
  assert.equal(result.results[0].alreadyCurrent, true);
});

test('a hung winget process is stopped after the timeout', async () => {
  let killed = false;
  const { runWingetUpdate } = loadUpdater(() => fakeChild({ onKill: () => { killed = true; } }));
  await assert.rejects(
    runWingetUpdate('Vendor.Hangs', () => {}, 'Hangs', { timeoutMs: 20 }),
    /bitmedi ve durduruldu/,
  );
  assert.equal(killed, true);
});

test('cancelling stops the running package and skips the rest', async () => {
  const controller = new AbortController();
  let launches = 0;
  let killed = 0;
  const { updateTools } = loadUpdater(() => {
    launches += 1;
    const child = fakeChild({ onKill: () => { killed += 1; } });
    setTimeout(() => controller.abort(), 5);
    return child;
  });
  const candidates = ['First', 'Second', 'Third'].map((name) => ({
    id: `winget:Vendor.${name}`, packageId: `Vendor.${name}`, name, provider: 'winget',
  }));
  const result = await updateTools(candidates.map((item) => item.id), {
    candidates,
    signal: controller.signal,
  });
  assert.equal(launches, 1);
  assert.equal(killed, 1);
  assert.equal(result.succeeded, 0);
  assert.equal(result.failed, 0);
  assert.equal(result.cancelled, 3);
  assert.deepEqual(result.errors, []);
});

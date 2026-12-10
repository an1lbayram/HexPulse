'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const updaterPath = require.resolve('../../src/core/updater');

function loadUpdater(spawn, updateProvider = () => {
  throw new Error('No provider updater configured for test.');
}) {
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'node:child_process' && parent?.filename === updaterPath) return { spawn };
    if (request === './providers' && parent?.filename === updaterPath) return { updateProvider };
    if (request === './logger' && parent?.filename === updaterPath) return { info() {}, warn() {}, error() {} };
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[updaterPath];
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

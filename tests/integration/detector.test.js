'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const { promisify } = require('node:util');
const detectorPath = require.resolve('../../src/core/detector');

function loadDetector(execFile, scanProviders = async () => []) {
  execFile[promisify.custom] = (command, args) => execFile.execute(command, args);
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'node:child_process' && parent?.filename === detectorPath) return { execFile };
    if (request === './providers' && parent?.filename === detectorPath) return { scanProviders };
    if (request === './logger' && parent?.filename === detectorPath) return { info() {}, warn() {}, error() {} };
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[detectorPath];
    return require(detectorPath);
  } finally {
    Module._load = originalLoad;
  }
}

test('scan detects developer tools before checking updates in their installed package managers', async () => {
  const calls = [];
  const providerCalls = [];
  const columns = (values) => values[0].padEnd(21) + values[1].padEnd(17) +
    values[2].padEnd(9) + values[3].padEnd(11) + values[4];
  const table = [
    columns(['Name', 'Id', 'Version', 'Available', 'Source']),
    '---------------------------------------------------------------',
    columns(['Example Editor', 'Vendor.Editor', '1.0', '2.0', 'winget']),
  ].join('\n');
  const execFile = (command, args, callback) => {
    execFile.execute(command, args).then(
      ({ stdout, stderr }) => callback(null, stdout, stderr),
      callback,
    );
  };
  execFile.execute = (command, args) => {
    calls.push({ command, args });
    if (command === 'winget.exe' && args[0] === 'upgrade') return Promise.resolve({ stdout: table, stderr: '' });
    if (command === 'winget.exe') return Promise.resolve({ stdout: 'v1.10.0', stderr: '' });
    const request = `${command} ${args.join(' ')}`;
    if (request.includes('npm.cmd')) return Promise.resolve({ stdout: '10.2.0', stderr: '' });
    if (request.includes('python.exe -m pip')) return Promise.resolve({ stdout: 'pip 24.0', stderr: '' });
    if (request.includes('python.exe')) return Promise.resolve({ stdout: 'Python 3.13.0', stderr: '' });
    if (request.includes('git.exe')) return Promise.resolve({ stdout: 'git version 2.45.0', stderr: '' });
    if (request.includes('code.cmd')) return Promise.resolve({ stdout: '1.95.0', stderr: '' });
    return Promise.resolve({ stdout: 'v22.1.0', stderr: '' });
  };
  const scanProviders = async (providerIds, { onProgress }) => {
    providerCalls.push(...providerIds);
    providerIds.forEach((provider, index) => onProgress({ provider, current: index + 1, total: providerIds.length }));
    return [
      {
        provider: 'npm',
        updates: [{ id: 'npm:eslint', name: 'eslint', packageId: 'eslint', version: '8.0.0', available: '9.0.0', provider: 'npm' }],
        inventory: [],
      },
      {
        provider: 'pip',
        updates: [{ id: 'pip:requests', name: 'requests', packageId: 'requests', version: '2.0.0', available: '2.1.0', provider: 'pip' }],
        inventory: [],
      },
      {
        provider: 'choco',
        updates: [{ id: 'choco:git.install', name: 'git.install', packageId: 'git.install', version: '2.45.0', available: '2.46.0', provider: 'choco' }],
        inventory: [],
      },
      { provider: 'vscode', updates: [], inventory: [], warning: 'VS Code eklentileri ayrı kontrol edilemiyor.' },
    ];
  };
  const { scanForUpdates } = loadDetector(execFile, scanProviders);
  const progress = [];
  const result = await scanForUpdates({ onProgress: (event) => progress.push(event) });

  assert.equal(progress[0].phase, 'scan-tools');
  assert.equal(progress[0].current, 0);
  assert.ok(progress.some((event) => event.phase === 'scan-updates'));
  assert.ok(progress.findIndex((event) => event.phase === 'scan-updates')
    > progress.findLastIndex((event) => event.phase === 'scan-tools'));
  assert.deepEqual(result.updates.map((item) => item.id), [
    'winget:Vendor.Editor',
    'npm:eslint',
    'pip:requests',
    'choco:git.install',
  ]);
  assert.equal(result.tools.length, 13);
  assert.ok(result.tools.every((tool) => tool.installed));
  assert.deepEqual(providerCalls, ['npm', 'pip', 'choco', 'vscode']);
  assert.match(result.warning, /VS Code eklentileri/);
  assert.ok(calls.some(({ command }) => command === 'winget.exe'));
});

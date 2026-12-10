'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const { promisify } = require('node:util');
const detectorPath = require.resolve('../../src/core/detector');

function loadDetector(execFile) {
  execFile[promisify.custom] = (command, args) => execFile.execute(command, args);
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'node:child_process' && parent?.filename === detectorPath) return { execFile };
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

test('scan combines winget updates with detected developer tools and reports progress', async () => {
  const calls = [];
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
    if (command === 'winget.exe') return Promise.resolve({ stdout: table, stderr: '' });
    const request = `${command} ${args.join(' ')}`;
    if (request.includes('npm.cmd')) return Promise.resolve({ stdout: '10.2.0', stderr: '' });
    if (request.includes('python.exe -m pip')) return Promise.resolve({ stdout: 'pip 24.0', stderr: '' });
    if (request.includes('python.exe')) return Promise.resolve({ stdout: 'Python 3.13.0', stderr: '' });
    if (request.includes('git.exe')) return Promise.resolve({ stdout: 'git version 2.45.0', stderr: '' });
    if (request.includes('code.cmd')) return Promise.resolve({ stdout: '1.95.0', stderr: '' });
    return Promise.resolve({ stdout: 'v22.1.0', stderr: '' });
  };
  const { scanForUpdates } = loadDetector(execFile);
  const progress = [];
  const result = await scanForUpdates({ onProgress: (event) => progress.push(event) });

  assert.deepEqual(progress[0], { phase: 'scan', message: 'Winget güncellemeleri aranıyor…' });
  assert.deepEqual(result.updates, [{
    name: 'Example Editor',
    id: 'winget:Vendor.Editor',
    version: '1.0',
    available: '2.0',
    source: 'winget',
    packageId: 'Vendor.Editor',
    provider: 'winget',
  }]);
  assert.equal(result.tools.length, 6);
  assert.ok(result.tools.every((tool) => tool.installed));
  assert.equal(result.warning, null);
  assert.ok(calls.some(({ command }) => command === 'winget.exe'));
});

'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

const actionsPath = require.resolve('../../src/core/dev-tool-actions');
function loadActions() {
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === './logger' && parent?.filename === actionsPath) return { info() {}, warn() {}, error() {} };
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[actionsPath];
    return require(actionsPath);
  } finally {
    Module._load = originalLoad;
  }
}

test('npm, Yarn, pip and pipx update themselves with fixed commands', async () => {
  const { canSelfUpdate, selfUpdateTool, getDownloadPage } = loadActions();
  const calls = [];
  const run = async (tool, args) => { calls.push([tool, args]); return { stdout: 'done', stderr: '' }; };
  for (const toolId of ['npm', 'yarn', 'pip', 'pipx']) {
    assert.equal(canSelfUpdate(toolId), true);
    assert.equal((await selfUpdateTool(toolId, { run })).success, true);
  }
  assert.deepEqual(calls, [
    ['npm', ['install', '-g', 'npm@latest']],
    ['npm', ['install', '-g', 'yarn@latest']],
    ['pip', ['-m', 'pip', 'install', '--upgrade', 'pip']],
    ['pip', ['-m', 'pip', 'install', '--user', '--upgrade', 'pipx']],
  ]);
  assert.equal(canSelfUpdate('node'), false);
  assert.equal(canSelfUpdate('__proto__'), false);
  await assert.rejects(selfUpdateTool('git', { run }), /güncellenemiyor/);
  assert.equal(getDownloadPage('java'), 'https://adoptium.net/temurin/releases/');
  assert.equal(getDownloadPage('toString'), null);
});

'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const { IPC_CHANNELS, INVOKE_CHANNELS } = require('../../src/utils/ipcChannels');

test('preload exposes only named invokes and removes its wrapped progress listener', async () => {
  const ipc = new EventEmitter();
  ipc.invoke = (...args) => Promise.resolve(args);
  let exposed;
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === 'electron' && parent?.filename.endsWith(`${require('node:path').sep}src${require('node:path').sep}preload.js`)) {
      return { contextBridge: { exposeInMainWorld: (name, value) => { exposed = { name, value }; } }, ipcRenderer: ipc };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[require.resolve('../../src/preload')];
    require('../../src/preload');
  } finally {
    Module._load = originalLoad;
    delete require.cache[require.resolve('../../src/preload')];
  }

  assert.equal(exposed.name, 'hexpulse');
  assert.equal('ipcRenderer' in exposed.value, false);
  assert.deepEqual(await exposed.value.tools.scan(), [IPC_CHANNELS.TOOLS_SCAN]);
  assert.deepEqual(await exposed.value.tools.update(['winget:Publisher.Product']), [
    IPC_CHANNELS.TOOLS_UPDATE,
    ['winget:Publisher.Product'],
  ]);
  assert.deepEqual(INVOKE_CHANNELS, [IPC_CHANNELS.APP_GET_VERSION, IPC_CHANNELS.TOOLS_SCAN, IPC_CHANNELS.TOOLS_UPDATE]);

  const received = [];
  const unsubscribe = exposed.value.tools.onProgress((payload) => received.push(payload));
  ipc.emit(IPC_CHANNELS.TOOLS_PROGRESS, {}, { phase: 'scan' });
  unsubscribe();
  ipc.emit(IPC_CHANNELS.TOOLS_PROGRESS, {}, { phase: 'update' });
  assert.deepEqual(received, [{ phase: 'scan' }]);
  assert.throws(() => exposed.value.tools.onProgress(null), /listener must be a function/);
});

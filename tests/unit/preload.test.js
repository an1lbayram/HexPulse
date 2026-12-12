'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const { EventEmitter } = require('node:events');
const { IPC_CHANNELS, INVOKE_CHANNELS } = require('../../src/utils/ipcChannels');
const preloadPath = require.resolve('../../src/preload');

test('preload exposes only named invokes and removes its wrapped progress listener', async () => {
  const ipc = new EventEmitter();
  ipc.invoke = (...args) => Promise.resolve(args);
  let exposed;
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (parent?.filename === preloadPath) {
      if (request !== 'electron') throw new Error('Sandboxed preloads cannot require local modules.');
      return {
        contextBridge: { exposeInMainWorld: (name, value) => { exposed = { name, value }; } },
        ipcRenderer: ipc,
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[preloadPath];
    require(preloadPath);
  } finally {
    Module._load = originalLoad;
    delete require.cache[preloadPath];
  }

  assert.equal(exposed.name, 'hexpulse');
  assert.equal('ipcRenderer' in exposed.value, false);
  assert.deepEqual(await exposed.value.tools.scan(), [IPC_CHANNELS.TOOLS_SCAN]);
  assert.deepEqual(await exposed.value.tools.update(['winget:Publisher.Product']), [
    IPC_CHANNELS.TOOLS_UPDATE,
    ['winget:Publisher.Product'],
  ]);
  assert.deepEqual(await exposed.value.tools.cancel(), [IPC_CHANNELS.TOOLS_CANCEL]);
  assert.deepEqual(await exposed.value.app.getAdminStatus(), [IPC_CHANNELS.APP_GET_ADMIN_STATUS]);
  assert.deepEqual(await exposed.value.app.relaunchAsAdmin(), [IPC_CHANNELS.APP_RELAUNCH_AS_ADMIN]);
  assert.deepEqual(INVOKE_CHANNELS, [
    IPC_CHANNELS.APP_GET_VERSION,
    IPC_CHANNELS.APP_GET_ADMIN_STATUS,
    IPC_CHANNELS.APP_RELAUNCH_AS_ADMIN,
    IPC_CHANNELS.TOOLS_SCAN,
    IPC_CHANNELS.TOOLS_UPDATE,
    IPC_CHANNELS.TOOLS_CANCEL,
    IPC_CHANNELS.DEVTOOLS_CHECK_LATEST,
    IPC_CHANNELS.DEVTOOLS_SELF_UPDATE,
    IPC_CHANNELS.DEVTOOLS_OPEN_DOWNLOAD,
    IPC_CHANNELS.STORE_SEARCH,
    IPC_CHANNELS.STORE_INSTALL,
    IPC_CHANNELS.INSTALLED_LIST,
    IPC_CHANNELS.INSTALLED_UNINSTALL,
    IPC_CHANNELS.BACKUP_EXPORT,
    IPC_CHANNELS.BACKUP_IMPORT,
  ]);
  assert.deepEqual(await exposed.value.devTools.checkLatest({ force: true }), [IPC_CHANNELS.DEVTOOLS_CHECK_LATEST, { force: true }]);
  assert.deepEqual(await exposed.value.devTools.selfUpdate('npm'), [IPC_CHANNELS.DEVTOOLS_SELF_UPDATE, 'npm']);
  assert.deepEqual(await exposed.value.devTools.openDownload('node'), [IPC_CHANNELS.DEVTOOLS_OPEN_DOWNLOAD, 'node']);
  assert.deepEqual(await exposed.value.store.search('code'), [IPC_CHANNELS.STORE_SEARCH, 'code']);
  assert.deepEqual(await exposed.value.store.install('winget:A.B'), [IPC_CHANNELS.STORE_INSTALL, 'winget:A.B']);
  assert.deepEqual(await exposed.value.installed.list(), [IPC_CHANNELS.INSTALLED_LIST]);
  assert.deepEqual(await exposed.value.installed.uninstall('winget:A.B', 'en'), [IPC_CHANNELS.INSTALLED_UNINSTALL, 'winget:A.B', 'en']);
  assert.deepEqual(await exposed.value.backup.exportPackages('tr'), [IPC_CHANNELS.BACKUP_EXPORT, 'tr']);
  assert.deepEqual(await exposed.value.backup.importPackages('tr'), [IPC_CHANNELS.BACKUP_IMPORT, 'tr']);

  const received = [];
  const unsubscribe = exposed.value.tools.onProgress((payload) => received.push(payload));
  ipc.emit(IPC_CHANNELS.TOOLS_PROGRESS, {}, { phase: 'scan' });
  unsubscribe();
  ipc.emit(IPC_CHANNELS.TOOLS_PROGRESS, {}, { phase: 'update' });
  assert.deepEqual(received, [{ phase: 'scan' }]);
  assert.throws(() => exposed.value.tools.onProgress(null), /listener must be a function/);
});

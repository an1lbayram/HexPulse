'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { pathToFileURL } = require('node:url');
const mainPath = require.resolve('../../src/main');
const coreDirectory = path.join(__dirname, '..', '..', 'src', 'core') + path.sep;
let scanCalls = 0;
let updateCalls = 0;

async function bootMain({ args = [], isPackaged = false, rendererUrl }) {
  const handlers = new Map();
  const mainFrame = { url: rendererUrl };
  const webContents = {
    mainFrame,
    send() {},
    setWindowOpenHandler() {},
    on() {},
  };
  let loadedUrl;
  let loadedFile;
  const opened = [];
  class BrowserWindow {
    constructor() { this.webContents = webContents; }
    loadURL(url) { loadedUrl = url; }
    loadFile(file) { loadedFile = file; }
    on() {}
    isDestroyed() { return false; }
  }
  const electron = {
    app: {
      isPackaged,
      whenReady: () => Promise.resolve(),
      on() {},
      getPath() { throw new Error('test logger uses console only'); },
      getVersion: () => '1.1.0',
    },
    BrowserWindow,
    shell: { openExternal: async (url) => { opened.push(url); } },
    ipcMain: { handle: (channel, handler) => handlers.set(channel, handler) },
  };
  const mainModule = require.resolve('../../src/main');
  const originalLoad = Module._load;
  const originalArgv = process.argv;
  Module._load = function load(request, parent, isMain) {
    if (request === 'electron' && parent?.filename === mainModule) return electron;
    if (request === './core/detector' && parent?.filename === mainModule) {
      return { scanForUpdates: async () => {
        scanCalls += 1;
        return { tools: [], updates: [{ packageId: 'Vendor.Product' }] };
      } };
    }
    if (request === './core/updater' && parent?.filename === mainModule) {
      return { updateTools: async (ids) => { updateCalls += 1; return { ids, succeeded: 1, failed: 0 }; } };
    }
    if (request === './core/logger' && parent?.filename === mainModule) return { info() {}, warn() {}, error() {} };
    if (request === './logger' && parent?.filename?.startsWith(coreDirectory)) return { info() {}, warn() {}, error() {} };
    return originalLoad.call(this, request, parent, isMain);
  };
  process.argv = [...originalArgv, ...args];
  try {
    delete require.cache[mainPath];
    require(mainPath);
  } finally {
    Module._load = originalLoad;
    process.argv = originalArgv;
  }

  await new Promise((resolve) => setImmediate(resolve));
  return { handlers, mainFrame, webContents, loadedUrl, loadedFile, opened };
}

test('main IPC rejects untrusted frames and runs scan/update only for the dev renderer', async () => {
  const { handlers, mainFrame, webContents, loadedUrl } = await bootMain({
    args: ['--dev'],
    rendererUrl: 'http://127.0.0.1:5173/',
  });
  assert.equal(loadedUrl, 'http://127.0.0.1:5173');
  const scan = handlers.get('tools:scan');
  const update = handlers.get('tools:update');
  assert.ok(scan);
  assert.ok(update);
  await assert.rejects(scan({ sender: {}, senderFrame: mainFrame }), /Unauthorized IPC sender/);
  await assert.rejects(scan({ sender: webContents, senderFrame: { url: 'https://attacker.example/' } }), /Unauthorized IPC sender/);
  assert.equal(scanCalls, 0);

  const event = { sender: webContents, senderFrame: mainFrame };
  const result = await scan(event);
  assert.equal(result.updates[0].packageId, 'Vendor.Product');
  assert.deepEqual(await update(event, ['winget:Vendor.Product']), {
    ids: ['winget:Vendor.Product'],
    succeeded: 1,
    failed: 0,
  });
  assert.equal(updateCalls, 1);
  await assert.rejects(update(event, [42]), /seçimi geçersiz/);

  const cancel = handlers.get('tools:cancel');
  assert.ok(cancel);
  assert.throws(() => cancel({ sender: {}, senderFrame: mainFrame }), /Unauthorized IPC sender/);
  assert.deepEqual(cancel(event), { cancelled: false });
});

test('admin status and relaunch are limited to the trusted renderer and the installed app', async () => {
  const { handlers, mainFrame, webContents } = await bootMain({
    args: ['--dev'],
    rendererUrl: 'http://127.0.0.1:5173/',
  });
  const status = handlers.get('app:get-admin-status');
  const relaunch = handlers.get('app:relaunch-as-admin');
  assert.ok(status);
  assert.ok(relaunch);
  const untrusted = { sender: webContents, senderFrame: { url: 'https://attacker.example/' } };
  await assert.rejects(status(untrusted), /Unauthorized IPC sender/);
  await assert.rejects(relaunch(untrusted), /Unauthorized IPC sender/);

  const event = { sender: webContents, senderFrame: mainFrame };
  const result = await status(event);
  assert.equal(typeof result.isAdmin, 'boolean');
  assert.equal(result.canRelaunch, false, 'development runs cannot relaunch elevated');
  await assert.rejects(relaunch(event), /yalnızca kurulu uygulamada/);
});

test('unpackaged npm start loads the built renderer instead of the dev server', async () => {
  const rendererPath = path.resolve(path.dirname(mainPath), '..', 'dist', 'index.html');
  const { loadedUrl, loadedFile } = await bootMain({
    rendererUrl: pathToFileURL(rendererPath).href,
  });

  assert.equal(loadedUrl, undefined);
  assert.equal(loadedFile, rendererPath);
});

test('developer tool, store, installed and backup channels validate their input in main', async () => {
  const { handlers, mainFrame, webContents, opened } = await bootMain({
    args: ['--dev'],
    rendererUrl: 'http://127.0.0.1:5173/',
  });
  const event = { sender: webContents, senderFrame: mainFrame };
  const untrusted = { sender: webContents, senderFrame: { url: 'https://attacker.example/' } };
  for (const channel of [
    'devtools:check-latest', 'devtools:self-update', 'devtools:open-download',
    'store:search', 'store:install', 'installed:list', 'installed:uninstall',
    'backup:export', 'backup:import',
  ]) {
    assert.ok(handlers.get(channel), `${channel} is registered`);
    await assert.rejects(handlers.get(channel)(untrusted), /Unauthorized IPC sender/);
  }

  await assert.rejects(handlers.get('devtools:self-update')(event, 'node'), /güncellenemiyor/);
  await assert.rejects(handlers.get('devtools:self-update')(event, 'npm'), /Önce tarama yapın/);
  await assert.rejects(handlers.get('devtools:open-download')(event, 'https://attacker.example/'), /indirme sayfası tanımlı değil/);
  assert.deepEqual(await handlers.get('devtools:open-download')(event, 'node'), { opened: true });
  assert.deepEqual(opened, ['https://nodejs.org/en/download']);

  if (process.platform === 'win32') {
    await assert.rejects(handlers.get('store:install')(event, 'winget:Vendor.App'), /son arama sonuçlarında yok/);
    await assert.rejects(handlers.get('installed:uninstall')(event, 'winget:Vendor.App'), /son listede yok/);
    return;
  }
  await assert.rejects(handlers.get('store:search')(event, 'vscode'), /yalnızca Windows/);
  await assert.rejects(handlers.get('store:install')(event, 'winget:Vendor.App'), /yalnızca Windows/);
  await assert.rejects(handlers.get('installed:uninstall')(event, 'winget:Vendor.App'), /yalnızca Windows/);
  await assert.rejects(handlers.get('backup:import')(event, 'tr'), /yalnızca Windows/);
});

const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { IPC_CHANNELS } = require('./utils/ipcChannels');
const { scanForUpdates } = require('./core/detector');
const { updateTools } = require('./core/updater');
const logger = require('./core/logger');

const currentDirectory = __dirname;
const isDevelopment = !app.isPackaged && process.argv.includes('--dev');
const rendererPath = join(currentDirectory, '..', 'dist', 'index.html');
let mainWindow;
let latestScan = null;
let operationRunning = false;
let updateController = null;

function isCreditUrl(url) {
  try {
    return new URL(url).origin === 'https://an1lbayram.vercel.app';
  } catch {
    return false;
  }
}

function sendProgress(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(IPC_CHANNELS.TOOLS_PROGRESS, payload);
}

function isTrustedRenderer(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) return false;
  if (event.senderFrame !== event.sender.mainFrame) return false;

  try {
    const senderUrl = new URL(event.senderFrame.url);
    return isDevelopment
      ? senderUrl.origin === 'http://127.0.0.1:5173'
      : senderUrl.href === pathToFileURL(rendererPath).href;
  } catch {
    return false;
  }
}

function registerIpcHandlers() {
  ipcMain.handle(IPC_CHANNELS.APP_GET_VERSION, (event) => {
    if (!isTrustedRenderer(event)) {
      throw new Error('Unauthorized IPC sender.');
    }
    return app.getVersion();
  });
  ipcMain.handle(IPC_CHANNELS.TOOLS_SCAN, async (event) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    if (operationRunning) throw new Error('Başka bir işlem devam ediyor.');
    operationRunning = true;
    try {
      const result = await scanForUpdates({ onProgress: sendProgress });
      latestScan = result;
      return result;
    } catch (error) {
      logger.error('Scan failed', error.message);
      sendProgress({ phase: 'error', message: error.message });
      throw new Error(error.message || 'Tarama başarısız oldu.');
    } finally { operationRunning = false; }
  });
  ipcMain.handle(IPC_CHANNELS.TOOLS_UPDATE, async (event, ids) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    if (operationRunning) throw new Error('Başka bir işlem devam ediyor.');
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) throw new Error('Güncelleme seçimi geçersiz.');
    if (!latestScan) throw new Error('Önce tarama yapın.');
    operationRunning = true;
    updateController = new AbortController();
    try {
      const result = await updateTools(ids, {
        candidates: latestScan.updates,
        onProgress: sendProgress,
        signal: updateController.signal,
      });
      return result;
    } catch (error) {
      logger.error('Update request failed', error.message);
      sendProgress({ phase: 'error', message: error.message });
      throw new Error(error.message || 'Güncelleme başarısız oldu.');
    } finally {
      operationRunning = false;
      updateController = null;
    }
  });
  ipcMain.handle(IPC_CHANNELS.TOOLS_CANCEL, (event) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    if (!updateController || updateController.signal.aborted) return { cancelled: false };
    logger.warn('Update batch cancelled by user.');
    sendProgress({ phase: 'update-cancelling', message: 'İptal isteniyor; çalışan paket durduruluyor…' });
    updateController.abort();
    return { cancelled: true };
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 860,
    minHeight: 600,
    title: 'HexPulse',
    backgroundColor: '#111827',
    webPreferences: {
      preload: join(currentDirectory, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isCreditUrl(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    let allowed = false;
    try {
      const target = new URL(targetUrl);
      allowed = isDevelopment
        ? target.origin === 'http://127.0.0.1:5173'
        : target.href === pathToFileURL(rendererPath).href;
    } catch {
      allowed = false;
    }
    if (!allowed) event.preventDefault();
  });

  if (isDevelopment) {
    mainWindow.loadURL('http://127.0.0.1:5173');
  } else {
    mainWindow.loadFile(rendererPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady()
  .then(() => {
    registerIpcHandlers();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  })
  .catch((error) => {
    console.error('Failed to start HexPulse:', error);
    app.quit();
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

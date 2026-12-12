const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { IPC_CHANNELS } = require('./utils/ipcChannels');
const { scanForUpdates } = require('./core/detector');
const { updateTools } = require('./core/updater');
const { isRunningAsAdmin } = require('./core/security');
const { relaunchAsAdmin } = require('./core/elevation');
const { startAutoUpdates } = require('./core/app-updates');
const { checkLatestVersions } = require('./core/version-sources');
const { canSelfUpdate, getDownloadPage, selfUpdateTool } = require('./core/dev-tool-actions');
const winget = require('./core/winget-catalog');
const logger = require('./core/logger');

const currentDirectory = __dirname;
const isDevelopment = !app.isPackaged && process.argv.includes('--dev');
const rendererPath = join(currentDirectory, '..', 'dist', 'index.html');
let mainWindow;
let latestScan = null;
let latestSearch = new Map();
let latestInstalled = new Map();
let operationRunning = false;
let operationController = null;

// Text for the native dialogs the main process opens. The renderer passes
// only a language code, which is checked against this list.
const DIALOG_TEXT = Object.freeze({
  tr: {
    cancel: 'Vazgeç',
    remove: 'Kaldır',
    install: 'Kur',
    uninstallTitle: 'Uygulamayı kaldır',
    uninstallMessage: (name) => `"${name}" kaldırılsın mı?`,
    uninstallDetail: 'Uygulama Winget ile sessizce kaldırılır. Bu işlem geri alınamaz.',
    exportTitle: 'Uygulama listesini dışa aktar',
    importTitle: 'Yedek dosyasını seç',
    importMessage: (count) => `${count} paket kurulacak.`,
    importDetail: 'Zaten kurulu olanlar atlanır. Kurulum uzun sürebilir ve lisans sözleşmeleri sizin adınıza kabul edilir.',
    fileFilter: 'Winget yedek dosyası',
    fileName: 'hexpulse-yedek',
  },
  en: {
    cancel: 'Cancel',
    remove: 'Uninstall',
    install: 'Install',
    uninstallTitle: 'Uninstall app',
    uninstallMessage: (name) => `Uninstall "${name}"?`,
    uninstallDetail: 'Winget removes the app silently. This cannot be undone.',
    exportTitle: 'Export app list',
    importTitle: 'Choose a backup file',
    importMessage: (count) => `${count} package(s) will be installed.`,
    importDetail: 'Apps that are already installed are skipped. This can take a while, and license agreements are accepted on your behalf.',
    fileFilter: 'Winget backup file',
    fileName: 'hexpulse-backup',
  },
});

function dialogText(lang) {
  return lang === 'en' ? DIALOG_TEXT.en : DIALOG_TEXT.tr;
}

function requireWindows() {
  if (process.platform !== 'win32') throw new Error('Bu işlem yalnızca Windows\'ta kullanılabilir.');
}

function userDataFile(name) {
  try {
    return join(app.getPath('userData'), name);
  } catch {
    return null;
  }
}

// Runs one operation at a time; long ones get an AbortController that the
// cancel channel can stop.
async function exclusive(task) {
  if (operationRunning) throw new Error('Başka bir işlem devam ediyor.');
  operationRunning = true;
  operationController = new AbortController();
  try {
    return await task(operationController.signal);
  } finally {
    operationRunning = false;
    operationController = null;
  }
}

function logLine(phase, message) {
  sendProgress({ phase, message });
}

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
  ipcMain.handle(IPC_CHANNELS.APP_GET_ADMIN_STATUS, async (event) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    const isWindows = process.platform === 'win32';
    const isAdmin = isWindows ? await isRunningAsAdmin() : false;
    return { isAdmin, canRelaunch: isWindows && app.isPackaged && !isAdmin };
  });
  ipcMain.handle(IPC_CHANNELS.APP_RELAUNCH_AS_ADMIN, async (event) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    if (operationRunning) throw new Error('Başka bir işlem devam ediyor.');
    if (!app.isPackaged) throw new Error('Yönetici olarak yeniden başlatma yalnızca kurulu uygulamada kullanılabilir.');
    if (await isRunningAsAdmin()) return { relaunched: false, reason: 'HexPulse zaten yönetici olarak çalışıyor.' };
    operationRunning = true;
    try {
      const result = await relaunchAsAdmin();
      if (result.relaunched) {
        logger.info('Relaunched HexPulse as administrator.');
        setImmediate(() => app.quit());
      }
      return result;
    } finally {
      operationRunning = false;
    }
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
    return exclusive(async (signal) => {
      try {
        return await updateTools(ids, {
          candidates: latestScan.updates,
          onProgress: sendProgress,
          signal,
        });
      } catch (error) {
        logger.error('Update request failed', error.message);
        sendProgress({ phase: 'error', message: error.message });
        throw new Error(error.message || 'Güncelleme başarısız oldu.');
      }
    });
  });
  ipcMain.handle(IPC_CHANNELS.TOOLS_CANCEL, (event) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    if (!operationController || operationController.signal.aborted) return { cancelled: false };
    logger.warn('Operation cancelled by user.');
    sendProgress({ phase: 'update-cancelling', message: 'İptal isteniyor; çalışan işlem durduruluyor…' });
    operationController.abort();
    return { cancelled: true };
  });

  ipcMain.handle(IPC_CHANNELS.DEVTOOLS_CHECK_LATEST, async (event, options) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    return checkLatestVersions(latestScan?.tools || [], {
      cachePath: userDataFile('latest-versions.json'),
      force: options?.force === true,
    });
  });
  ipcMain.handle(IPC_CHANNELS.DEVTOOLS_SELF_UPDATE, async (event, toolId) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    if (!canSelfUpdate(toolId)) throw new Error('Bu araç HexPulse içinden güncellenemiyor.');
    if (!latestScan?.tools?.some((tool) => tool.id === toolId && tool.installed)) {
      throw new Error('Araç kurulu görünmüyor. Önce tarama yapın.');
    }
    return exclusive(async (signal) => {
      logLine('devtools', `${toolId} güncelleniyor…`);
      try {
        const result = await selfUpdateTool(toolId, { signal });
        logLine('devtools', `${toolId} güncellendi. Yeni sürümü görmek için yeniden tarayın.`);
        return result;
      } catch (error) {
        const message = error.name === 'AbortError' ? 'İşlem iptal edildi.' : (error.stderr || error.message || 'Güncelleme başarısız oldu.').trim().slice(-600);
        logLine('error', `${toolId}: ${message}`);
        throw new Error(message);
      }
    });
  });
  ipcMain.handle(IPC_CHANNELS.DEVTOOLS_OPEN_DOWNLOAD, async (event, toolId) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    const url = getDownloadPage(toolId);
    if (!url) throw new Error('Bu araç için indirme sayfası tanımlı değil.');
    await shell.openExternal(url);
    return { opened: true };
  });

  ipcMain.handle(IPC_CHANNELS.STORE_SEARCH, async (event, query) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    return exclusive(async () => {
      const packages = await winget.searchPackages(query);
      latestSearch = new Map(packages.map((item) => [item.key, item]));
      return { packages };
    });
  });
  ipcMain.handle(IPC_CHANNELS.STORE_INSTALL, async (event, key) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    requireWindows();
    const item = typeof key === 'string' ? latestSearch.get(key) : null;
    if (!item) throw new Error('Paket son arama sonuçlarında yok. Yeniden arayın.');
    return exclusive(async (signal) => {
      logLine('store', `${item.name} (${item.id}) kuruluyor…`);
      try {
        await winget.installPackage(item, { signal, onOutput: (line) => logLine('store', line) });
        logLine('store', `${item.name} kuruldu.`);
        return { success: true, id: item.id };
      } catch (error) {
        logLine('error', `${item.name}: ${error.message}`);
        throw new Error(error.message);
      }
    });
  });

  ipcMain.handle(IPC_CHANNELS.INSTALLED_LIST, async (event) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    return exclusive(async () => {
      const result = await winget.listInstalled();
      latestInstalled = new Map(result.packages.map((item) => [item.key, item]));
      return result;
    });
  });
  ipcMain.handle(IPC_CHANNELS.INSTALLED_UNINSTALL, async (event, key, lang) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    requireWindows();
    const item = typeof key === 'string' ? latestInstalled.get(key) : null;
    if (!item) throw new Error('Uygulama son listede yok. Listeyi yenileyin.');
    return exclusive(async (signal) => {
      const text = dialogText(lang);
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'warning',
        title: text.uninstallTitle,
        message: text.uninstallMessage(item.name),
        detail: `${item.id}\n\n${text.uninstallDetail}`,
        buttons: [text.remove, text.cancel],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      });
      if (response !== 0) return { cancelled: true };
      logLine('installed', `${item.name} kaldırılıyor…`);
      try {
        await winget.uninstallPackage(item, { signal, onOutput: (line) => logLine('installed', line) });
        latestInstalled.delete(key);
        logLine('installed', `${item.name} kaldırıldı.`);
        return { success: true, id: item.id };
      } catch (error) {
        logLine('error', `${item.name}: ${error.message}`);
        throw new Error(error.message);
      }
    });
  });

  ipcMain.handle(IPC_CHANNELS.BACKUP_EXPORT, async (event, lang) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    requireWindows();
    return exclusive(async (signal) => {
      const text = dialogText(lang);
      const date = new Date().toISOString().slice(0, 10);
      const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
        title: text.exportTitle,
        defaultPath: join(app.getPath('documents'), `${text.fileName}-${date}.json`),
        filters: [{ name: text.fileFilter, extensions: ['json'] }],
      });
      if (canceled || !filePath) return { cancelled: true };
      const target = /\.json$/i.test(filePath) ? filePath : `${filePath}.json`;
      logLine('backup', 'Uygulama listesi dışa aktarılıyor…');
      try {
        await winget.exportPackages(target, { signal, onOutput: (line) => logLine('backup', line) });
        logLine('backup', `Liste kaydedildi: ${target}`);
        return { success: true, filePath: target };
      } catch (error) {
        logLine('error', error.message);
        throw new Error(error.message);
      }
    });
  });
  ipcMain.handle(IPC_CHANNELS.BACKUP_IMPORT, async (event, lang) => {
    if (!isTrustedRenderer(event)) throw new Error('Unauthorized IPC sender.');
    requireWindows();
    return exclusive(async (signal) => {
      const text = dialogText(lang);
      const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
        title: text.importTitle,
        properties: ['openFile'],
        filters: [{ name: text.fileFilter, extensions: ['json'] }],
      });
      if (canceled || !filePaths?.[0]) return { cancelled: true };
      const filePath = filePaths[0];
      const { ids } = await winget.readImportFile(filePath);
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        title: text.importTitle,
        message: text.importMessage(ids.length),
        detail: text.importDetail,
        buttons: [text.install, text.cancel],
        defaultId: 1,
        cancelId: 1,
        noLink: true,
      });
      if (response !== 0) return { cancelled: true };
      logLine('backup', `${ids.length} paket yedekten kuruluyor…`);
      try {
        await winget.importPackages(filePath, { signal, onOutput: (line) => logLine('backup', line) });
        logLine('backup', 'Yedekten kurulum tamamlandı.');
        return { success: true, count: ids.length };
      } catch (error) {
        logLine('error', error.message);
        throw new Error(error.message);
      }
    });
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

// The Squirrel.Windows installer starts the app with --squirrel-* flags to
// create or remove shortcuts; those runs must exit without opening a window.
const handledSquirrelEvent = process.platform === 'win32'
  && app.isPackaged
  && require('electron-squirrel-startup');

if (handledSquirrelEvent) {
  app.quit();
} else {
  app.whenReady()
    .then(() => {
      registerIpcHandlers();
      createWindow();
      startAutoUpdates({ app, logger });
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
}

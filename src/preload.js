const { contextBridge, ipcRenderer } = require('electron');

// Sandboxed preloads cannot require local modules, so keep these in sync with utils/ipcChannels.js.
const IPC_CHANNELS = Object.freeze({
  APP_GET_VERSION: 'app:get-version',
  APP_GET_ADMIN_STATUS: 'app:get-admin-status',
  APP_RELAUNCH_AS_ADMIN: 'app:relaunch-as-admin',
  TOOLS_SCAN: 'tools:scan',
  TOOLS_UPDATE: 'tools:update',
  TOOLS_CANCEL: 'tools:cancel',
  TOOLS_PROGRESS: 'tools:progress',
  DEVTOOLS_CHECK_LATEST: 'devtools:check-latest',
  DEVTOOLS_SELF_UPDATE: 'devtools:self-update',
  DEVTOOLS_OPEN_DOWNLOAD: 'devtools:open-download',
  STORE_SEARCH: 'store:search',
  STORE_INSTALL: 'store:install',
  INSTALLED_LIST: 'installed:list',
  INSTALLED_UNINSTALL: 'installed:uninstall',
  BACKUP_EXPORT: 'backup:export',
  BACKUP_IMPORT: 'backup:import',
});
const INVOKE_CHANNELS = Object.freeze([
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

const allowedChannels = new Set(INVOKE_CHANNELS);

function invoke(channel, ...args) {
  if (!allowedChannels.has(channel)) {
    return Promise.reject(new Error('Unsupported IPC channel.'));
  }
  return ipcRenderer.invoke(channel, ...args);
}

// Expose narrow, named operations; never expose ipcRenderer itself.
contextBridge.exposeInMainWorld('hexpulse', Object.freeze({
  app: Object.freeze({
    getVersion: () => invoke(IPC_CHANNELS.APP_GET_VERSION),
    getAdminStatus: () => invoke(IPC_CHANNELS.APP_GET_ADMIN_STATUS),
    relaunchAsAdmin: () => invoke(IPC_CHANNELS.APP_RELAUNCH_AS_ADMIN),
  }),
  tools: Object.freeze({
    scan: () => invoke(IPC_CHANNELS.TOOLS_SCAN),
    update: (ids) => invoke(IPC_CHANNELS.TOOLS_UPDATE, ids),
    cancel: () => invoke(IPC_CHANNELS.TOOLS_CANCEL),
    onProgress: (listener) => {
      if (typeof listener !== 'function') throw new TypeError('Progress listener must be a function.');
      const wrapped = (_event, payload) => listener(payload);
      ipcRenderer.on(IPC_CHANNELS.TOOLS_PROGRESS, wrapped);
      return () => ipcRenderer.removeListener(IPC_CHANNELS.TOOLS_PROGRESS, wrapped);
    },
  }),
  devTools: Object.freeze({
    checkLatest: (options) => invoke(IPC_CHANNELS.DEVTOOLS_CHECK_LATEST, options),
    selfUpdate: (toolId) => invoke(IPC_CHANNELS.DEVTOOLS_SELF_UPDATE, toolId),
    openDownload: (toolId) => invoke(IPC_CHANNELS.DEVTOOLS_OPEN_DOWNLOAD, toolId),
  }),
  store: Object.freeze({
    search: (query) => invoke(IPC_CHANNELS.STORE_SEARCH, query),
    install: (key) => invoke(IPC_CHANNELS.STORE_INSTALL, key),
  }),
  installed: Object.freeze({
    list: () => invoke(IPC_CHANNELS.INSTALLED_LIST),
    uninstall: (key, lang) => invoke(IPC_CHANNELS.INSTALLED_UNINSTALL, key, lang),
  }),
  backup: Object.freeze({
    exportPackages: (lang) => invoke(IPC_CHANNELS.BACKUP_EXPORT, lang),
    importPackages: (lang) => invoke(IPC_CHANNELS.BACKUP_IMPORT, lang),
  }),
}));

// Guard future bridge additions against accidental channel expansion.
if (allowedChannels.size !== INVOKE_CHANNELS.length) {
  throw new Error('HexPulse IPC channel list contains duplicates.');
}

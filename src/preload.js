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
});
const INVOKE_CHANNELS = Object.freeze([
  IPC_CHANNELS.APP_GET_VERSION,
  IPC_CHANNELS.APP_GET_ADMIN_STATUS,
  IPC_CHANNELS.APP_RELAUNCH_AS_ADMIN,
  IPC_CHANNELS.TOOLS_SCAN,
  IPC_CHANNELS.TOOLS_UPDATE,
  IPC_CHANNELS.TOOLS_CANCEL,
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
}));

// Guard future bridge additions against accidental channel expansion.
if (allowedChannels.size !== INVOKE_CHANNELS.length) {
  throw new Error('HexPulse IPC channel list contains duplicates.');
}

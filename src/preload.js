const { contextBridge, ipcRenderer } = require('electron');
const { IPC_CHANNELS, INVOKE_CHANNELS } = require('./utils/ipcChannels');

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
  }),
  tools: Object.freeze({
    scan: () => invoke(IPC_CHANNELS.TOOLS_SCAN),
    update: (ids) => invoke(IPC_CHANNELS.TOOLS_UPDATE, ids),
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

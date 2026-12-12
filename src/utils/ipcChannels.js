/** IPC channel names shared by the main process and the preload bridge. */
const IPC_CHANNELS = Object.freeze({
  APP_GET_VERSION: 'app:get-version',
  TOOLS_SCAN: 'tools:scan',
  TOOLS_UPDATE: 'tools:update',
  TOOLS_CANCEL: 'tools:cancel',
  TOOLS_PROGRESS: 'tools:progress',
});

/** Only channels listed here may be invoked by the renderer. */
const INVOKE_CHANNELS = Object.freeze([
  IPC_CHANNELS.APP_GET_VERSION,
  IPC_CHANNELS.TOOLS_SCAN,
  IPC_CHANNELS.TOOLS_UPDATE,
  IPC_CHANNELS.TOOLS_CANCEL,
]);

module.exports = { IPC_CHANNELS, INVOKE_CHANNELS };

/** IPC channel names shared by the main process and the preload bridge. */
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

/** Only channels listed here may be invoked by the renderer. */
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

module.exports = { IPC_CHANNELS, INVOKE_CHANNELS };

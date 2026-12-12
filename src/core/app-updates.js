'use strict';

// Releases are published on GitHub; update.electronjs.org serves them to the
// Squirrel.Windows updater built into Electron.
const UPDATE_REPOSITORY = 'an1lbayram/HexPulse';

const UPDATE_DIALOG = Object.freeze({
  title: 'HexPulse güncellemesi',
  detail: 'HexPulse\'un yeni sürümü indirildi. Güncellemeyi uygulamak için uygulamayı yeniden başlatın.',
  restartButtonText: 'Yeniden başlat',
  laterButtonText: 'Sonra',
});

/**
 * Starts background self-update checks for an installed (packaged) Windows
 * build. Development runs and other platforms are skipped.
 */
function startAutoUpdates({ app, logger, platform = process.platform, loadUpdater = () => require('update-electron-app') }) {
  if (!app.isPackaged || platform !== 'win32') return null;
  try {
    const { updateElectronApp, UpdateSourceType, makeUserNotifier } = loadUpdater();
    return updateElectronApp({
      updateSource: { type: UpdateSourceType.ElectronPublicUpdateService, repo: UPDATE_REPOSITORY },
      updateInterval: '6 hours',
      logger: {
        log: (...args) => logger.info(args.join(' ')),
        info: (message) => logger.info(message),
        warn: (message) => logger.warn(message),
        error: (message) => logger.error(message),
      },
      notifyUser: true,
      onNotifyUser: makeUserNotifier(UPDATE_DIALOG),
    });
  } catch (error) {
    logger.warn('Auto-update could not start', error.message);
    return null;
  }
}

module.exports = { startAutoUpdates, UPDATE_REPOSITORY, UPDATE_DIALOG };

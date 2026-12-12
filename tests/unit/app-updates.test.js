'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { startAutoUpdates, UPDATE_REPOSITORY, UPDATE_DIALOG } = require('../../src/core/app-updates');

const logger = { info() {}, warn() {}, error() {} };

function fakeUpdater(calls) {
  return () => ({
    UpdateSourceType: { ElectronPublicUpdateService: 0 },
    makeUserNotifier: (dialog) => ({ dialog }),
    updateElectronApp: (options) => { calls.push(options); return { stopUpdates() {} }; },
  });
}

test('auto-update runs only for the packaged Windows app', () => {
  const calls = [];
  assert.equal(startAutoUpdates({ app: { isPackaged: false }, logger, platform: 'win32', loadUpdater: fakeUpdater(calls) }), null);
  assert.equal(startAutoUpdates({ app: { isPackaged: true }, logger, platform: 'linux', loadUpdater: fakeUpdater(calls) }), null);
  assert.equal(calls.length, 0);

  assert.ok(startAutoUpdates({ app: { isPackaged: true }, logger, platform: 'win32', loadUpdater: fakeUpdater(calls) }));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].updateSource, { type: 0, repo: UPDATE_REPOSITORY });
  assert.equal(UPDATE_REPOSITORY, 'an1lbayram/HexPulse');
  assert.equal(calls[0].notifyUser, true);
  assert.deepEqual(calls[0].onNotifyUser, { dialog: UPDATE_DIALOG });
  assert.match(UPDATE_DIALOG.restartButtonText, /Yeniden başlat/);
});

test('auto-update failures are logged instead of crashing the app', () => {
  const warnings = [];
  const result = startAutoUpdates({
    app: { isPackaged: true },
    logger: { ...logger, warn: (...args) => warnings.push(args.join(' ')) },
    platform: 'win32',
    loadUpdater: () => { throw new Error('module missing'); },
  });
  assert.equal(result, null);
  assert.match(warnings[0], /module missing/);
});

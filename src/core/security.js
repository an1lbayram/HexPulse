'use strict';

const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);

// Winget flags for an unattended upgrade: no installer UI and no prompt for
// source or package agreements. Without --accept-package-agreements, packages
// that ship a license are rejected under --disable-interactivity.
const WINGET_UPGRADE_FLAGS = Object.freeze([
  '--exact',
  '--silent',
  '--accept-package-agreements',
  '--accept-source-agreements',
  '--disable-interactivity',
]);

function isValidPackageId(id) {
  return typeof id === 'string' && id.length <= 200 && /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(id);
}

function buildWingetUpgradeArgs(id) {
  return ['upgrade', '--id', id, ...WINGET_UPGRADE_FLAGS];
}

function validateWingetUpgrade(id, args, platform = os.platform()) {
  if (platform !== 'win32' || !isValidPackageId(id) || !Array.isArray(args)) return false;
  const expected = buildWingetUpgradeArgs(id);
  return args.length === expected.length && expected.every((value, index) => args[index] === value);
}

async function isRunningAsAdmin() {
  if (os.platform() !== 'win32') return false;
  try { await execFileAsync('net.exe', ['session'], { windowsHide: true, timeout: 5000 }); return true; }
  catch { return false; }
}

module.exports = {
  WINGET_UPGRADE_FLAGS,
  isValidPackageId,
  buildWingetUpgradeArgs,
  validateWingetUpgrade,
  isRunningAsAdmin,
};

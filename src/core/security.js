'use strict';

const os = require('node:os');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);

function isValidPackageId(id) {
  return typeof id === 'string' && id.length <= 200 && /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(id);
}

function validateWingetUpgrade(id, args) {
  return os.platform() === 'win32' && isValidPackageId(id) && Array.isArray(args) &&
    args.length === 6 && args[0] === 'upgrade' && args[1] === '--id' && args[2] === id &&
    args[3] === '--exact' && args[4] === '--accept-source-agreements' && args[5] === '--disable-interactivity';
}

async function isRunningAsAdmin() {
  if (os.platform() !== 'win32') return false;
  try { await execFileAsync('net.exe', ['session'], { windowsHide: true, timeout: 5000 }); return true; }
  catch { return false; }
}

module.exports = { isValidPackageId, validateWingetUpgrade, isRunningAsAdmin };

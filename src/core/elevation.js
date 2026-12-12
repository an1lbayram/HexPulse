'use strict';

const os = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

// How long Windows waits for the user to answer the UAC prompt before we give up.
const UAC_PROMPT_TIMEOUT_MS = 2 * 60 * 1000;

function quotePowerShellLiteral(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

/**
 * Builds the PowerShell call that starts `executablePath` elevated. Windows
 * shows one UAC prompt; Start-Process throws when the user declines it, so the
 * PowerShell process exits non-zero and the current instance keeps running.
 */
function buildRelaunchCommand(executablePath) {
  if (typeof executablePath !== 'string'
    || !path.win32.isAbsolute(executablePath)
    || !/\.exe$/i.test(executablePath)
    || /[\r\n\0]/.test(executablePath)) {
    throw new Error('Uygulama yolu geçersiz.');
  }
  return {
    command: 'powershell.exe',
    args: [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Start-Process -FilePath ${quotePowerShellLiteral(executablePath)} -Verb RunAs -ErrorAction Stop`,
    ],
  };
}

/**
 * Starts a new elevated copy of HexPulse. Resolves `{ relaunched: true }` once
 * Windows accepted the UAC prompt, so the caller can quit this instance.
 */
async function relaunchAsAdmin({
  executablePath = process.execPath,
  platform = os.platform(),
  run = execFileAsync,
} = {}) {
  if (platform !== 'win32') throw new Error('Yönetici olarak yeniden başlatma yalnızca Windows\'ta kullanılabilir.');
  const { command, args } = buildRelaunchCommand(executablePath);
  try {
    await run(command, args, { windowsHide: true, timeout: UAC_PROMPT_TIMEOUT_MS });
    return { relaunched: true };
  } catch {
    return { relaunched: false, reason: 'Yönetici izni verilmedi.' };
  }
}

module.exports = { buildRelaunchCommand, relaunchAsAdmin, quotePowerShellLiteral, UAC_PROMPT_TIMEOUT_MS };

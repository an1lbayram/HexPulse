'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

// Keep at most two files of about 5 MB each: hexpulse.log and hexpulse.old.log.
const MAX_LOG_BYTES = 5 * 1024 * 1024;

let logFile;
let oldLogFile;
let currentSize = 0;
try {
  const directory = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(directory, { recursive: true });
  logFile = path.join(directory, 'hexpulse.log');
  oldLogFile = path.join(directory, 'hexpulse.old.log');
  try { currentSize = fs.statSync(logFile).size; } catch { currentSize = 0; }
} catch {
  // Logging remains available in the console if Electron's data path is not ready.
}

function rotateIfNeeded(nextBytes) {
  if (currentSize + nextBytes <= MAX_LOG_BYTES) return;
  try {
    fs.rmSync(oldLogFile, { force: true });
    fs.renameSync(logFile, oldLogFile);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('HexPulse log rotation failed:', error.message);
  }
  currentSize = 0;
}

function write(level, message, details) {
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${message}${details ? ` ${details}` : ''}`;
  (level === 'error' ? console.error : console.log)(line);
  if (logFile) {
    const entry = `${line}\n`;
    const bytes = Buffer.byteLength(entry, 'utf8');
    try {
      rotateIfNeeded(bytes);
      fs.appendFileSync(logFile, entry, 'utf8');
      currentSize += bytes;
    } catch (error) {
      console.error('HexPulse log write failed:', error.message);
    }
  }
}

module.exports = Object.freeze({
  info: (message, details) => write('info', message, details),
  warn: (message, details) => write('warn', message, details),
  error: (message, details) => write('error', message, details),
  MAX_LOG_BYTES,
});

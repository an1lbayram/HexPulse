'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');

let logFile;
try {
  const directory = path.join(app.getPath('userData'), 'logs');
  fs.mkdirSync(directory, { recursive: true });
  logFile = path.join(directory, 'hexpulse.log');
} catch {
  // Logging remains available in the console if Electron's data path is not ready.
}

function write(level, message, details) {
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${message}${details ? ` ${details}` : ''}`;
  (level === 'error' ? console.error : console.log)(line);
  if (logFile) {
    try { fs.appendFileSync(logFile, `${line}\n`, 'utf8'); } catch (error) { console.error('HexPulse log write failed:', error.message); }
  }
}

module.exports = Object.freeze({
  info: (message, details) => write('info', message, details),
  warn: (message, details) => write('warn', message, details),
  error: (message, details) => write('error', message, details),
});

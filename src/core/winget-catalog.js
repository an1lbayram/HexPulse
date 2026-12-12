'use strict';

const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');
const { parseWingetSearchOutput, parseWingetListOutput } = require('./winget-parser');
const { isValidPackageId } = require('./security');
const logger = require('./logger');

const execFileAsync = promisify(execFile);
const QUERY_TIMEOUT_MS = 2 * 60 * 1000;
const INSTALL_TIMEOUT_MS = 30 * 60 * 1000;
const IMPORT_TIMEOUT_MS = 2 * 60 * 60 * 1000;
const MAX_IMPORT_FILE_BYTES = 5 * 1024 * 1024;
const SEARCH_LIMIT = 50;
const KNOWN_SOURCES = new Set(['winget', 'msstore']);
const NON_INTERACTIVE = Object.freeze(['--accept-source-agreements', '--disable-interactivity']);

function isWindows(platform = os.platform()) {
  return platform === 'win32';
}

function isValidSearchQuery(query) {
  return typeof query === 'string'
    && query.trim().length >= 2
    && query.length <= 100
    && /^[\p{L}\p{N}][\p{L}\p{N} .\-_+#]*$/u.test(query.trim());
}

// IDs from `winget list` include local ones such as
// "ARP\Machine\X64\{GUID}" or "MSIX\Publisher.App_1.0_x64__hash". They are
// passed as a single argument without a shell; the first character rule keeps
// them from being read as a winget option.
function isValidInstalledId(id) {
  return typeof id === 'string'
    && id.length <= 512
    && /^[A-Za-z0-9{]/.test(id)
    // eslint-disable-next-line no-control-regex
    && !/[\u0000-\u001f"]/.test(id);
}

function packageKey(item) {
  return `${item.source || 'local'}:${item.id}`;
}

function buildSearchArgs(query) {
  return ['search', '--query', query.trim(), '--count', String(SEARCH_LIMIT), ...NON_INTERACTIVE];
}

function buildListArgs() {
  return ['list', ...NON_INTERACTIVE];
}

function buildInstallArgs(item) {
  if (!item || !isValidPackageId(item.id)) throw new Error('Kurulacak paket geçersiz.');
  const args = ['install', '--id', item.id, '--exact', '--silent', '--accept-package-agreements', ...NON_INTERACTIVE];
  if (KNOWN_SOURCES.has(item.source)) args.push('--source', item.source);
  return args;
}

function buildUninstallArgs(item) {
  if (!item || !isValidInstalledId(item.id)) throw new Error('Kaldırılacak uygulama geçersiz.');
  return ['uninstall', '--id', item.id, '--exact', '--silent', ...NON_INTERACTIVE];
}

function buildExportArgs(filePath) {
  return ['export', '--output', filePath, '--accept-source-agreements', '--disable-interactivity'];
}

function buildImportArgs(filePath) {
  return [
    'import', '--import-file', filePath, '--ignore-unavailable',
    '--accept-package-agreements', ...NON_INTERACTIVE,
  ];
}

async function runQuery(args, { exec = execFileAsync } = {}) {
  try {
    const { stdout = '' } = await exec('winget.exe', args, {
      windowsHide: true, timeout: QUERY_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024, encoding: 'utf8',
    });
    return stdout;
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Winget bulunamadı. Windows App Installer kurulumunu kontrol edin.');
    // `winget search` exits with a non-zero code when nothing matches.
    if (typeof error.stdout === 'string' && error.stdout.trim()) return error.stdout;
    throw new Error((error.stderr || error.message || 'Winget komutu başarısız oldu.').trim());
  }
}

async function searchPackages(query, { platform, exec } = {}) {
  if (!isWindows(platform)) throw new Error('Mağaza araması yalnızca Windows\'ta kullanılabilir.');
  if (!isValidSearchQuery(query)) throw new Error('Arama metni 2-100 karakter olmalı; harf, rakam, boşluk ve . - _ + # kullanılabilir.');
  const parsed = parseWingetSearchOutput(await runQuery(buildSearchArgs(query), { exec }));
  return parsed.packages.map((item) => ({ ...item, key: packageKey(item) }));
}

async function listInstalled({ platform, exec } = {}) {
  if (!isWindows(platform)) throw new Error('Yüklü uygulama listesi yalnızca Windows\'ta kullanılabilir.');
  const parsed = parseWingetListOutput(await runQuery(buildListArgs(), { exec }));
  return {
    packages: parsed.packages
      .filter((item) => isValidInstalledId(item.id))
      .map((item) => ({ ...item, key: packageKey(item) })),
    truncated: parsed.truncated,
  };
}

function cancelledError() {
  const error = new Error('İşlem iptal edildi.');
  error.cancelled = true;
  return error;
}

// Winget draws progress bars and spinners with carriage returns. Only lines
// with readable text are passed on to the activity log.
function readableLines(text) {
  return text.split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 1 && !/[█▒]/.test(line) && !/^[-\\|/\s]+$/.test(line));
}

function runWinget(args, {
  timeoutMs = INSTALL_TIMEOUT_MS,
  signal,
  onOutput = () => {},
  spawnImpl = spawn,
} = {}) {
  if (signal?.aborted) return Promise.reject(cancelledError());
  return new Promise((resolve, reject) => {
    const child = spawnImpl('winget.exe', args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let settled = false;
    let stopReason = null;
    const stop = (reason) => {
      if (settled || stopReason) return;
      stopReason = reason;
      try { child.kill(); } catch { /* already gone */ }
    };
    const timer = setTimeout(() => stop('timeout'), timeoutMs);
    const onAbort = () => stop('cancel');
    signal?.addEventListener('abort', onAbort, { once: true });
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      callback(value);
    };
    const forward = (stream) => stream?.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      output = `${output}${text}`.slice(-20000);
      for (const line of readableLines(text)) onOutput(line);
    });
    forward(child.stdout);
    forward(child.stderr);
    child.once('error', (error) => finish(reject, error.code === 'ENOENT'
      ? new Error('Winget bulunamadı. Windows App Installer kurulumunu kontrol edin.')
      : error));
    child.once('close', (code) => {
      if (stopReason === 'cancel') return finish(reject, cancelledError());
      if (stopReason === 'timeout') {
        return finish(reject, new Error(`Winget ${Math.round(timeoutMs / 60000)} dakika içinde bitmedi ve durduruldu.`));
      }
      if (code === 0) return finish(resolve, { success: true, code });
      const lines = readableLines(output);
      const error = new Error((lines.slice(-3).join(' ') || `Winget çıkış kodu: ${code}`).slice(-600));
      error.code = code;
      return finish(reject, error);
    });
  });
}

async function installPackage(item, options = {}) {
  const args = buildInstallArgs(item);
  logger.info(`Installing with winget: ${item.id}`);
  return runWinget(args, { timeoutMs: INSTALL_TIMEOUT_MS, ...options });
}

async function uninstallPackage(item, options = {}) {
  const args = buildUninstallArgs(item);
  logger.info(`Uninstalling with winget: ${item.id}`);
  return runWinget(args, { timeoutMs: INSTALL_TIMEOUT_MS, ...options });
}

function isSafeFilePath(filePath) {
  return typeof filePath === 'string'
    && path.isAbsolute(filePath)
    && filePath.length <= 1024
    // eslint-disable-next-line no-control-regex
    && !/[\u0000-\u001f"]/.test(filePath)
    && /\.json$/i.test(filePath);
}

async function exportPackages(filePath, options = {}) {
  if (!isSafeFilePath(filePath)) throw new Error('Yedek dosyasının yolu geçersiz.');
  return runWinget(buildExportArgs(filePath), { timeoutMs: QUERY_TIMEOUT_MS * 5, ...options });
}

/** Reads a winget export file and returns the package ids it would install. */
async function readImportFile(filePath, { readFile = fs.readFile } = {}) {
  if (!isSafeFilePath(filePath)) throw new Error('Yedek dosyasının yolu geçersiz.');
  const raw = await readFile(filePath);
  if (raw.length > MAX_IMPORT_FILE_BYTES) throw new Error('Yedek dosyası çok büyük.');
  let data;
  try {
    data = JSON.parse(raw.toString('utf8').replace(/^﻿/, ''));
  } catch {
    throw new Error('Yedek dosyası okunamadı; geçerli bir winget dışa aktarma dosyası seçin.');
  }
  const ids = (Array.isArray(data?.Sources) ? data.Sources : [])
    .flatMap((source) => (Array.isArray(source?.Packages) ? source.Packages : []))
    .map((item) => item?.PackageIdentifier)
    .filter((id) => typeof id === 'string' && id.length > 0);
  if (!ids.length) throw new Error('Yedek dosyasında kurulacak paket bulunamadı.');
  return { ids };
}

async function importPackages(filePath, options = {}) {
  if (!isSafeFilePath(filePath)) throw new Error('Yedek dosyasının yolu geçersiz.');
  return runWinget(buildImportArgs(filePath), { timeoutMs: IMPORT_TIMEOUT_MS, ...options });
}

module.exports = {
  isValidSearchQuery,
  isValidInstalledId,
  isSafeFilePath,
  packageKey,
  buildSearchArgs,
  buildListArgs,
  buildInstallArgs,
  buildUninstallArgs,
  buildExportArgs,
  buildImportArgs,
  readableLines,
  runWinget,
  searchPackages,
  listInstalled,
  installPackage,
  uninstallPackage,
  exportPackages,
  readImportFile,
  importPackages,
};

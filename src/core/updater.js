'use strict';

const { spawn } = require('node:child_process');
const { buildWingetUpgradeArgs, validateWingetUpgrade, isValidPackageId } = require('./security');
const { updateProvider } = require('./providers');
const logger = require('./logger');

function isValidUpdateCandidate(candidate) {
  if (!candidate || typeof candidate.packageId !== 'string') return false;
  if (candidate.provider === 'winget') {
    return candidate.id === `winget:${candidate.packageId}` && isValidPackageId(candidate.packageId);
  }
  return ['npm', 'pip', 'choco'].includes(candidate.provider)
    && candidate.id === `${candidate.provider}:${candidate.packageId}`;
}

const WINGET_UPDATE_TIMEOUT_MS = 30 * 60 * 1000;
// APPINSTALLER_CLI_ERROR_UPDATE_NOT_APPLICABLE (0x8A15002B): nothing newer to
// install for this package, so it is already current. Node may report it
// signed or unsigned depending on the platform.
const WINGET_NOT_APPLICABLE_CODES = new Set([0x8A15002B, 0x8A15002B - 0x100000000]);

function cancelledError() {
  const error = new Error('İşlem iptal edildi.');
  error.cancelled = true;
  return error;
}

function runWingetUpdate(packageId, onProgress = () => {}, packageName = packageId, {
  signal,
  timeoutMs = WINGET_UPDATE_TIMEOUT_MS,
} = {}) {
  const args = buildWingetUpgradeArgs(packageId);
  if (!validateWingetUpgrade(packageId, args)) return Promise.reject(new Error('Güncelleme komutu güvenlik denetiminden geçmedi.'));
  if (signal?.aborted) return Promise.reject(cancelledError());
  return new Promise((resolve, reject) => {
    logger.info(`Starting winget update: ${packageId}`);
    const child = spawn('winget.exe', args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let settled = false;
    let stderr = '';
    let stopReason = null;
    const stop = (reason) => {
      if (settled || stopReason) return;
      stopReason = reason;
      logger.warn(`Stopping winget update (${reason}): ${packageId}`);
      try { child.kill(); } catch { /* the process may already be gone */ }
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
    const forward = (stream, level) => stream.on('data', (chunk) => {
      const text = chunk.toString('utf8');
      if (level === 'error') stderr += text;
      logger[level === 'error' ? 'warn' : 'info'](text.trim());
      const percentages = level === 'info'
        ? Array.from(text.matchAll(/(\d{1,3})%/g), (match) => Number(match[1])).filter((value) => value <= 100)
        : [];
      const packagePercent = percentages.pop();
      onProgress({
        phase: 'update',
        packageId,
        packageName,
        stream: level,
        message: text,
        ...(packagePercent === undefined ? {} : { packagePercent }),
      });
    });
    forward(child.stdout, 'info');
    forward(child.stderr, 'error');
    child.once('error', (error) => {
      logger.error(`Winget failed to start for ${packageId}`, error.message);
      finish(reject, error);
    });
    child.once('close', (code) => {
      if (stopReason === 'cancel') {
        finish(reject, cancelledError());
      } else if (stopReason === 'timeout') {
        const minutes = Math.round(timeoutMs / 60000);
        finish(reject, new Error(`Winget ${minutes} dakika içinde bitmedi ve durduruldu.`));
      } else if (code === 0 || WINGET_NOT_APPLICABLE_CODES.has(code)) {
        logger.info(`Winget update completed: ${packageId} (code ${code})`);
        finish(resolve, { packageId, success: true, code, alreadyCurrent: code !== 0 });
      } else {
        const error = new Error((stderr.trim() || `Winget çıkış kodu: ${code}`).slice(-1200));
        error.code = code;
        logger.error(`Winget update failed: ${packageId}`, error.message);
        finish(reject, error);
      }
    });
  });
}

async function updateTools(packageIds, { onProgress = () => {}, candidates, signal } = {}) {
  const requested = Array.isArray(packageIds) ? [...new Set(packageIds)] : [];
  if (!requested.length || requested.length > 200) throw new Error('Güncellenecek paket seçimi geçersiz.');
  const candidatesById = new Map((candidates || [])
    .filter((candidate) => candidate && typeof candidate.id === 'string')
    .map((candidate) => [candidate.id, candidate]));
  const valid = requested.map((id) => candidatesById.get(id)).filter(isValidUpdateCandidate);
  if (valid.length !== requested.length) throw new Error('Seçimde taramada bulunmayan veya geçersiz paket var. Yeniden tarayın.');

  const startedAt = Date.now();
  const results = [];
  for (let index = 0; index < valid.length; index += 1) {
    const candidate = valid[index];
    const { packageId, provider } = candidate;
    const packageName = candidate.name || packageId;
    if (signal?.aborted) {
      results.push({ packageId, success: false, cancelled: true, error: 'İptal edildiği için atlandı.' });
      continue;
    }
    onProgress({
      phase: 'update-start',
      packageId,
      packageName,
      provider,
      current: index + 1,
      completed: index,
      total: valid.length,
      packagePercent: null,
      startedAt,
      message: `${packageName} güncelleniyor (${index + 1}/${valid.length}) · ${provider}.`,
    });
    try {
      const result = provider === 'winget'
        ? await runWingetUpdate(packageId, onProgress, packageName, { signal })
        : await updateProvider(provider, candidate, { signal });
      results.push({ ...result, packageId, success: result.success === true });
    } catch (error) {
      const cancelled = error.cancelled === true || error.name === 'AbortError' || signal?.aborted === true;
      results.push({
        packageId,
        success: false,
        ...(cancelled ? { cancelled: true } : {}),
        error: cancelled ? 'İşlem iptal edildi.' : error.message,
      });
    }
    onProgress({
      phase: 'update-item-complete',
      packageId,
      packageName,
      provider,
      current: index + 1,
      completed: index + 1,
      total: valid.length,
      packagePercent: null,
      startedAt,
      success: results[index].success,
    });
  }
  const summary = {
    results,
    succeeded: results.filter((item) => item.success).length,
    failed: results.filter((item) => !item.success && !item.cancelled).length,
    cancelled: results.filter((item) => item.cancelled).length,
    errors: results.filter((item) => !item.success && !item.cancelled).map(({ packageId, error }) => ({ packageId, error })),
  };
  logger.info(`Update batch complete: ${summary.succeeded} succeeded, ${summary.failed} failed, ${summary.cancelled} cancelled.`);
  onProgress({
    phase: 'update-complete',
    ...summary,
    current: valid.length,
    completed: valid.length,
    total: valid.length,
    packagePercent: null,
    startedAt,
    packageId: null,
    packageName: null,
    message: summary.cancelled
      ? `${summary.succeeded} başarılı, ${summary.failed} başarısız, ${summary.cancelled} iptal edildi.`
      : `${summary.succeeded} başarılı, ${summary.failed} başarısız.`,
  });
  return summary;
}

module.exports = { runWingetUpdate, updateTools, WINGET_UPDATE_TIMEOUT_MS };

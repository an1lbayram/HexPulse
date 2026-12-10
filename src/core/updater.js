'use strict';

const { spawn } = require('node:child_process');
const { validateWingetUpgrade, isValidPackageId } = require('./security');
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

function runWingetUpdate(packageId, onProgress = () => {}, packageName = packageId) {
  const args = ['upgrade', '--id', packageId, '--exact', '--accept-source-agreements', '--disable-interactivity'];
  if (!validateWingetUpgrade(packageId, args)) return Promise.reject(new Error('Güncelleme komutu güvenlik denetiminden geçmedi.'));
  return new Promise((resolve, reject) => {
    logger.info(`Starting winget update: ${packageId}`);
    const child = spawn('winget.exe', args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let settled = false;
    let stderr = '';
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
      if (settled) return;
      settled = true;
      logger.error(`Winget failed to start for ${packageId}`, error.message);
      reject(error);
    });
    child.once('close', (code) => {
      if (settled) return;
      settled = true;
      if (code === 0) {
        logger.info(`Winget update completed: ${packageId}`);
        resolve({ packageId, success: true, code });
      } else {
        const error = new Error((stderr.trim() || `Winget çıkış kodu: ${code}`).slice(-1200));
        error.code = code;
        logger.error(`Winget update failed: ${packageId}`, error.message);
        reject(error);
      }
    });
  });
}

async function updateTools(packageIds, { onProgress = () => {}, candidates } = {}) {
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
        ? await runWingetUpdate(packageId, onProgress, packageName)
        : await updateProvider(provider, candidate);
      results.push({ ...result, packageId, success: result.success === true });
    } catch (error) {
      results.push({ packageId, success: false, error: error.message });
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
    failed: results.filter((item) => !item.success).length,
    errors: results.filter((item) => !item.success).map(({ packageId, error }) => ({ packageId, error })),
  };
  logger.info(`Update batch complete: ${summary.succeeded} succeeded, ${summary.failed} failed.`);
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
    message: `${summary.succeeded} başarılı, ${summary.failed} başarısız.`,
  });
  return summary;
}

module.exports = { runWingetUpdate, updateTools };

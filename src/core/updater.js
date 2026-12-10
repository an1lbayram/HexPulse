'use strict';

const { spawn } = require('node:child_process');
const { validateWingetUpgrade, isValidPackageId } = require('./security');
const logger = require('./logger');

function runWingetUpdate(packageId, onProgress = () => {}) {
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
      onProgress({ phase: 'update', packageId, stream: level, message: text });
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
  const candidateIds = new Set((candidates || []).map((item) => item.packageId).filter(isValidPackageId));
  const valid = requested.filter((id) => id.startsWith('winget:') && isValidPackageId(id.slice(7)) && candidateIds.has(id.slice(7)));
  if (valid.length !== requested.length) throw new Error('Seçimde taramada bulunmayan veya geçersiz paket var. Yeniden tarayın.');

  const results = [];
  for (let index = 0; index < valid.length; index += 1) {
    const packageId = valid[index].slice(7);
    onProgress({ phase: 'update-start', packageId, current: index + 1, total: valid.length, message: `${packageId} güncelleniyor (${index + 1}/${valid.length}). Windows yönetici onayı isteyebilir.` });
    try {
      results.push(await runWingetUpdate(packageId, onProgress));
    } catch (error) {
      results.push({ packageId, success: false, error: error.message });
    }
    onProgress({ phase: 'update-item-complete', packageId, current: index + 1, total: valid.length, success: results[index].success });
  }
  const summary = {
    results,
    succeeded: results.filter((item) => item.success).length,
    failed: results.filter((item) => !item.success).length,
    errors: results.filter((item) => !item.success).map(({ packageId, error }) => ({ packageId, error })),
  };
  logger.info(`Update batch complete: ${summary.succeeded} succeeded, ${summary.failed} failed.`);
  onProgress({ phase: 'update-complete', ...summary, message: `${summary.succeeded} başarılı, ${summary.failed} başarısız.` });
  return summary;
}

module.exports = { runWingetUpdate, updateTools };

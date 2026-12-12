'use strict';

const { runTool, isPackageName } = require('./command');
const TOOLS = require('../../config/tools');

// `choco outdated --limit-output` prints name|current|available|pinned.
// Pinned packages are skipped because `choco upgrade` refuses them.
function parseOutdated(output) {
  const rows = String(output || '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line.includes('|'));
  const updates = [];
  for (const line of rows) {
    const [packageId, version, available, pinned] = line.split('|');
    if (!isPackageName(packageId) || !version || !available) {
      throw new Error('Chocolatey güncelleme listesinde geçersiz paket satırı var.');
    }
    if (String(pinned).trim().toLowerCase() === 'true') continue;
    updates.push({
      id: `choco:${packageId}`,
      name: packageId,
      packageId,
      version,
      available,
      provider: 'choco',
    });
  }
  return updates;
}

async function scan() {
  const { stdout } = await runTool('choco', ['outdated', '--limit-output']);
  return { provider: 'choco', updates: parseOutdated(stdout), inventory: [] };
}

async function update(candidate, { signal } = {}) {
  if (!candidate || candidate.provider !== 'choco' || !isPackageName(candidate.packageId)) {
    throw new Error('Chocolatey güncelleme hedefi geçersiz.');
  }
  const { stdout, stderr } = await runTool('choco', [
    'upgrade', candidate.packageId, '--yes', '--no-progress',
  ], { timeout: TOOLS.choco.updateTimeout, signal });
  return { provider: 'choco', packageId: candidate.packageId, success: true, output: `${stdout}\n${stderr}`.trim() };
}

module.exports = { id: 'choco', scan, update, parseOutdated };

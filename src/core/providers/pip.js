'use strict';

const { runTool, isPackageName } = require('./command');
const TOOLS = require('../../config/tools');

function parseOutdated(output) {
  const parsed = JSON.parse(output || '[]');
  if (!Array.isArray(parsed)) throw new Error('pip güncelleme listesi beklenen biçimde değil.');
  return parsed.map((item) => {
    if (!item || !isPackageName(item.name)) throw new Error('pip paket listesinde geçersiz paket adı var.');
    return {
      id: `pip:${item.name}`,
      name: item.name,
      packageId: item.name,
      version: item.version || null,
      available: item.latest_version || item.latest || null,
      provider: 'pip',
    };
  });
}

async function scan() {
  const { stdout } = await runTool('pip', ['-m', 'pip', 'list', '--outdated', '--format=json']);
  return { provider: 'pip', updates: parseOutdated(stdout), inventory: [] };
}

async function update(candidate, { signal } = {}) {
  if (!candidate || candidate.provider !== 'pip' || !isPackageName(candidate.packageId)) {
    throw new Error('pip güncelleme hedefi geçersiz.');
  }
  const { stdout, stderr } = await runTool('pip', ['-m', 'pip', 'install', '--upgrade', candidate.packageId], {
    timeout: TOOLS.pip.updateTimeout,
    signal,
  });
  return { provider: 'pip', packageId: candidate.packageId, success: true, output: `${stdout}\n${stderr}`.trim() };
}

module.exports = { id: 'pip', scan, update, parseOutdated };

'use strict';

const { runTool, isPackageName } = require('./command');

function parseOutdated(output) {
  return String(output || '').split(/\r?\n/).map((line) => line.trim()).filter((line) => line.includes('|')).map((line) => {
    const [packageId, version, available] = line.split('|');
    if (!isPackageName(packageId) || !version || !available) {
      throw new Error('Chocolatey güncelleme listesinde geçersiz paket satırı var.');
    }
    return {
      id: `choco:${packageId}`,
      name: packageId,
      packageId,
      version,
      available,
      provider: 'choco',
    };
  });
}

async function scan() {
  const { stdout } = await runTool('choco', ['outdated', '--limit-output']);
  return { provider: 'choco', updates: parseOutdated(stdout), inventory: [] };
}

async function update(candidate) {
  if (!candidate || candidate.provider !== 'choco' || !isPackageName(candidate.packageId)) {
    throw new Error('Chocolatey güncelleme hedefi geçersiz.');
  }
  const { stdout, stderr } = await runTool('choco', [
    'upgrade', candidate.packageId, '--yes', '--no-progress',
  ]);
  return { provider: 'choco', packageId: candidate.packageId, success: true, output: `${stdout}\n${stderr}`.trim() };
}

module.exports = { id: 'choco', scan, update, parseOutdated };

'use strict';

const { runTool, isPackageName } = require('./command');
const TOOLS = require('../../config/tools');

function parseOutdated(output) {
  const parsed = JSON.parse(output || '{}');
  return Object.entries(parsed).map(([name, details]) => ({
    id: `npm:${name}`,
    name,
    packageId: name,
    version: details.current || null,
    available: details.latest || details.wanted || null,
    provider: 'npm',
  }));
}

async function scan() {
  const { stdout } = await runTool('npm', ['outdated', '--global', '--json'], { allowExitCodes: [1] });
  return { provider: 'npm', updates: parseOutdated(stdout), inventory: [] };
}

async function update(candidate, { signal } = {}) {
  if (!candidate || candidate.provider !== 'npm' || !isPackageName(candidate.packageId)) {
    throw new Error('npm güncelleme hedefi geçersiz.');
  }
  const { stdout, stderr } = await runTool('npm', ['install', '--global', `${candidate.packageId}@latest`], {
    timeout: TOOLS.npm.updateTimeout,
    signal,
  });
  return { provider: 'npm', packageId: candidate.packageId, success: true, output: `${stdout}\n${stderr}`.trim() };
}

module.exports = { id: 'npm', scan, update, parseOutdated };

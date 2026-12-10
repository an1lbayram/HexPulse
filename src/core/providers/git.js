'use strict';

const { runTool } = require('./command');
const TOOLS = require('../../config/tools');
const { parseWingetOutput } = require('../winget-parser');

async function scan() {
  const versionResult = await runTool('git', ['--version']);
  const versionMatch = `${versionResult.stdout}\n${versionResult.stderr}`.match(/git version\s+(\S+)/i);
  const { stdout, stderr } = await runTool('winget', [
    'upgrade', '--id', TOOLS.git.packageId, '--exact',
    '--accept-source-agreements', '--disable-interactivity',
  ]);
  const parsed = parseWingetOutput(`${stdout || ''}\n${stderr || ''}`);
  const updates = parsed.apps.map((app) => ({
    id: `winget:${TOOLS.git.packageId}`,
    name: app.name || TOOLS.git.name,
    packageId: TOOLS.git.packageId,
    version: app.version || versionMatch?.[1] || null,
    available: app.available || null,
    provider: 'git',
  }));
  return {
    provider: 'git',
    updates,
    inventory: [{ name: TOOLS.git.name, version: versionMatch?.[1] || null }],
  };
}

async function update(candidate) {
  if (!candidate || candidate.provider !== 'git' || candidate.packageId !== TOOLS.git.packageId) {
    throw new Error('Git güncelleme hedefi geçersiz.');
  }
  const { stdout, stderr } = await runTool('winget', [
    'upgrade', '--id', TOOLS.git.packageId, '--exact',
    '--accept-source-agreements', '--disable-interactivity',
  ]);
  return { provider: 'git', packageId: TOOLS.git.packageId, success: true, output: `${stdout}\n${stderr}`.trim() };
}

module.exports = { id: 'git', scan, update };

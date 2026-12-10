'use strict';

const { runTool } = require('./command');

function parseExtensions(output) {
  return String(output || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((entry) => {
    const separator = entry.lastIndexOf('@');
    const packageId = separator > 0 ? entry.slice(0, separator) : entry;
    const version = separator > 0 ? entry.slice(separator + 1) : null;
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.[A-Za-z0-9][A-Za-z0-9._-]*$/.test(packageId)) {
      throw new Error('VS Code eklenti listesinde geçersiz bir kimlik var.');
    }
    return { id: `vscode:${packageId}`, name: packageId, packageId, version, provider: 'vscode' };
  });
}

async function scan() {
  const { stdout } = await runTool('vscode', ['--list-extensions', '--show-versions']);
  const inventory = parseExtensions(stdout);
  return {
    provider: 'vscode',
    updates: [],
    inventory,
    warning: 'VS Code CLI güncel olmayan eklentileri ayrı listelemez; güncelleme komutu tüm eklentileri denetler.',
  };
}

async function update() {
  const { stdout, stderr } = await runTool('vscode', ['--update-extensions']);
  return { provider: 'vscode', success: true, output: `${stdout}\n${stderr}`.trim() };
}

module.exports = { id: 'vscode', scan, update, parseExtensions };

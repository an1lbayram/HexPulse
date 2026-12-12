'use strict';

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { platform } = require('node:os');
const { parseWingetOutput } = require('./winget-parser');
const { scanProviders } = require('./providers');
const logger = require('./logger');

const execFileAsync = promisify(execFile);
const TIMEOUT_MS = 120000;
const DEV_TOOLS = Object.freeze([
  { id: 'node', name: 'Node.js', command: 'node.exe', args: ['--version'], pattern: /^v?(\d+\.\d+\.\d+)/m },
  { id: 'npm', name: 'npm', command: 'npm.cmd', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
  { id: 'yarn', name: 'Yarn', command: 'yarn.cmd', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
  { id: 'python', name: 'Python', command: 'python.exe', args: ['--version'], pattern: /Python\s+(\d+\.\d+\.\d+)/m },
  { id: 'pip', name: 'pip', command: 'python.exe', args: ['-m', 'pip', '--version'], pattern: /pip\s+(\d+\.\d+(?:\.\d+)?)/m },
  { id: 'pipx', name: 'pipx', command: 'pipx.exe', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
  { id: 'java', name: 'Java', command: 'java.exe', args: ['-version'], pattern: /version\s+"?(\d+(?:\.\d+){1,2})/i },
  { id: 'dotnet', name: '.NET SDK', command: 'dotnet.exe', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
  { id: 'cpp', name: 'C++ Compiler (g++)', command: 'g++.exe', args: ['--version'], pattern: /g\+\+.*?(\d+\.\d+\.\d+)/i },
  { id: 'git', name: 'Git', command: 'git.exe', args: ['--version'], pattern: /git version\s+(\d+\.\d+\.\d+)/m },
  { id: 'vscode', name: 'Visual Studio Code', command: 'code.cmd', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
  { id: 'choco', name: 'Chocolatey', command: 'choco.exe', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
  { id: 'winget', name: 'Winget', command: 'winget.exe', args: ['--version'], pattern: /v?(\d+\.\d+\.\d+)/m },
]);

async function checkToolStatus(tool) {
  try {
    // Windows does not execute .cmd files directly through execFile.
    const command = platform() === 'win32' && /\.cmd$/i.test(tool.command) ? process.env.ComSpec || 'cmd.exe' : tool.command;
    const args = command === tool.command
      ? tool.args
      : ['/d', '/s', '/c', `"${tool.command} ${tool.args.join(' ')}"`];
    const { stdout = '', stderr = '' } = await execFileAsync(command, args, { windowsHide: true, timeout: 8000, maxBuffer: 1024 * 1024 });
    const output = `${stdout}\n${stderr}`.trim();
    const match = output.match(tool.pattern);
    return { id: tool.id, name: tool.name, installed: true, version: match?.[1] || 'Bilinmiyor' };
  } catch (error) {
    logger.info(`${tool.name} detection: ${error.code || error.message}`);
    return { id: tool.id, name: tool.name, installed: false, version: null };
  }
}

async function scanForUpdates({ onProgress = () => {} } = {}) {
  onProgress({
    phase: 'scan-tools',
    current: 0,
    total: DEV_TOOLS.length,
    message: 'Kurulu geliştirici araçları ve paket yöneticileri aranıyor…',
  });
  let detectedTools = 0;
  const tools = await Promise.all(DEV_TOOLS.map(async (tool) => {
    const result = await checkToolStatus(tool);
    detectedTools += 1;
    onProgress({
      phase: 'scan-tools',
      current: detectedTools,
      total: DEV_TOOLS.length,
      toolId: tool.id,
      toolName: tool.name,
      installed: result.installed,
      message: `${tool.name}: ${result.installed ? 'algılandı' : 'bulunamadı'}.`,
    });
    return result;
  }));

  const installed = new Set(tools.filter((tool) => tool.installed).map((tool) => tool.id));
  const providerIds = ['npm', 'pip', 'choco', 'vscode'].filter((id) => installed.has(id));
  const hasWinget = installed.has('winget');
  const totalSources = providerIds.length + Number(hasWinget);
  let completedSources = 0;
  const reportSource = (sourceId, error) => {
    completedSources += 1;
    onProgress({
      phase: 'scan-updates',
      current: completedSources,
      total: totalSources,
      sourceId,
      message: error
        ? `${sourceId}: tarama tamamlanamadı.`
        : `${sourceId}: tarama tamamlandı.`,
    });
  };
  onProgress({
    phase: 'scan-updates',
    current: 0,
    total: totalSources,
    message: totalSources
      ? 'Bulunan paket yöneticilerinde güncellemeler aranıyor…'
      : 'Kullanılabilir paket yöneticisi bulunamadı.',
  });

  const providerResultsPromise = scanProviders(providerIds, {
    onProgress: ({ provider, error }) => reportSource(provider, error),
  });
  const wingetResultPromise = hasWinget
    ? execFileAsync('winget.exe', ['upgrade', '--accept-source-agreements', '--disable-interactivity'], {
      windowsHide: true, timeout: TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8',
    }).then(
      (result) => {
        reportSource('winget');
        return result;
      },
      (error) => {
        reportSource('winget', error);
        return { stdout: error.stdout || '', stderr: error.stderr || '', wingetError: error };
      },
    )
    : Promise.resolve(null);
  const [wingetResult, providerResults] = await Promise.all([wingetResultPromise, providerResultsPromise]);

  const wingetParsed = wingetResult
    ? parseWingetOutput(`${wingetResult.stdout || ''}\n${wingetResult.stderr || ''}`)
    : { apps: [] };
  const updates = wingetParsed.apps.map((app) => ({
    ...app,
    id: `winget:${app.id}`,
    packageId: app.id,
    provider: 'winget',
  }));
  const warnings = [];
  if (wingetParsed.truncated) {
    warnings.push(`Winget ${wingetParsed.truncated} paketin kimliğini kısalttığı için bu paketler listelenmedi.`);
  }
  if (wingetResult?.wingetError && !wingetParsed.apps.length) {
    const error = wingetResult.wingetError;
    warnings.push(error.code === 'ENOENT'
      ? 'Winget bulunamadı. Windows App Installer kurulumunu kontrol edin.'
      : (error.stderr || error.message || 'Winget taraması başarısız.').trim());
  }
  for (const result of providerResults) {
    updates.push(...(result.updates || []));
    if (result.error) warnings.push(`${result.provider} taraması başarısız: ${result.error}`);
    if (result.warning) warnings.push(result.warning);
  }

  const uniqueUpdates = [...new Map(updates.map((item) => [item.id, item])).values()];
  logger.info(`Scan complete: ${uniqueUpdates.length} update(s), ${tools.filter((tool) => tool.installed).length} developer tool(s) detected.`);
  return {
    tools,
    updates: uniqueUpdates,
    warning: warnings.length ? warnings.join(' ') : null,
    scannedAt: new Date().toISOString(),
  };
}

module.exports = { checkToolStatus, scanForUpdates, DEV_TOOLS };

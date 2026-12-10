'use strict';

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { platform } = require('node:os');
const { parseWingetOutput } = require('./winget-parser');
const logger = require('./logger');

const execFileAsync = promisify(execFile);
const TIMEOUT_MS = 120000;
const DEV_TOOLS = Object.freeze([
  { id: 'node', name: 'Node.js', command: 'node.exe', args: ['--version'], pattern: /^v?(\d+\.\d+\.\d+)/m },
  { id: 'npm', name: 'npm', command: 'npm.cmd', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
  { id: 'python', name: 'Python', command: 'python.exe', args: ['--version'], pattern: /Python\s+(\d+\.\d+\.\d+)/m },
  { id: 'pip', name: 'pip', command: 'python.exe', args: ['-m', 'pip', '--version'], pattern: /pip\s+(\d+\.\d+(?:\.\d+)?)/m },
  { id: 'git', name: 'Git', command: 'git.exe', args: ['--version'], pattern: /git version\s+(\d+\.\d+\.\d+)/m },
  { id: 'vscode', name: 'Visual Studio Code', command: 'code.cmd', args: ['--version'], pattern: /(\d+\.\d+\.\d+)/m },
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
  onProgress({ phase: 'scan', message: 'Winget güncellemeleri aranıyor…' });
  const [wingetResult, tools] = await Promise.all([
    execFileAsync('winget.exe', ['upgrade', '--accept-source-agreements', '--disable-interactivity'], {
      windowsHide: true, timeout: TIMEOUT_MS, maxBuffer: 8 * 1024 * 1024, encoding: 'utf8',
    }),
    Promise.all(DEV_TOOLS.map(checkToolStatus)),
  ]).then((results) => [results[0], results[1]]).catch(async (error) => {
    if (error?.code !== 'ENOENT' && error?.stdout === undefined) throw error;
    // winget exits nonzero when no source is configured; stdout still contains the table when present.
    const toolResults = await Promise.all(DEV_TOOLS.map(checkToolStatus));
    return [{ stdout: error.stdout || '', stderr: error.stderr || '', wingetError: error }, toolResults];
  });
  const parsed = parseWingetOutput(`${wingetResult.stdout || ''}\n${wingetResult.stderr || ''}`);
  if (wingetResult.wingetError && !parsed.apps.length) {
    const error = wingetResult.wingetError;
    const unavailable = error.code === 'ENOENT' ? 'Winget bulunamadı. Windows App Installer kurulumunu kontrol edin.' : (error.stderr || error.message || 'Winget taraması başarısız.').trim();
    logger.warn('Winget scan failed', unavailable);
    return { tools, updates: [], warning: unavailable, scannedAt: new Date().toISOString() };
  }
  logger.info(`Scan complete: ${parsed.apps.length} winget update(s), ${tools.filter((tool) => tool.installed).length} developer tool(s) detected.`);
  return {
    tools,
    updates: parsed.apps.map((app) => ({ ...app, id: `winget:${app.id}`, packageId: app.id, provider: 'winget' })),
    warning: null,
    scannedAt: new Date().toISOString(),
  };
}

module.exports = { checkToolStatus, scanForUpdates, DEV_TOOLS };

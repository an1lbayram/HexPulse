'use strict';

const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { platform } = require('node:os');
const TOOLS = require('../../config/tools');

const execFileAsync = promisify(execFile);

async function runTool(toolId, args, { allowExitCodes = [], timeout, signal } = {}) {
  const tool = TOOLS[toolId];
  if (!tool) throw new Error(`Tanınmayan araç: ${toolId}`);

  let command = tool.command;
  let commandArgs = args;
  if (platform() === 'win32' && /\.cmd$/i.test(command)) {
    commandArgs = ['/d', '/s', '/c', `${command} ${args.join(' ')}`];
    command = process.env.ComSpec || 'cmd.exe';
  }

  try {
    return await execFileAsync(command, commandArgs, {
      windowsHide: true,
      timeout: timeout ?? tool.timeout,
      ...(signal ? { signal } : {}),
      maxBuffer: 4 * 1024 * 1024,
      encoding: 'utf8',
    });
  } catch (error) {
    if (allowExitCodes.includes(error.code) && error.stdout !== undefined) {
      return { stdout: error.stdout, stderr: error.stderr || '' };
    }
    throw error;
  }
}

function isPackageName(value) {
  return typeof value === 'string' &&
    /^(?:@[A-Za-z0-9._-]+\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value);
}

module.exports = { runTool, isPackageName };

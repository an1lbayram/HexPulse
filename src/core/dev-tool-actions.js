'use strict';

const { runTool } = require('./providers/command');
const { SELF_UPDATES, DOWNLOAD_PAGES } = require('../config/dev-tools');
const TOOLS = require('../config/tools');
const logger = require('./logger');

function canSelfUpdate(toolId) {
  return typeof toolId === 'string' && Object.hasOwn(SELF_UPDATES, toolId);
}

function getDownloadPage(toolId) {
  return typeof toolId === 'string' && Object.hasOwn(DOWNLOAD_PAGES, toolId) ? DOWNLOAD_PAGES[toolId] : null;
}

/** Updates npm, Yarn, pip or pipx with its own fixed command. */
async function selfUpdateTool(toolId, { signal, run = runTool } = {}) {
  if (!canSelfUpdate(toolId)) throw new Error('Bu araç HexPulse içinden güncellenemiyor.');
  const { tool, args } = SELF_UPDATES[toolId];
  logger.info(`Self-updating developer tool: ${toolId}`);
  const { stdout = '', stderr = '' } = await run(tool, [...args], {
    timeout: TOOLS[tool].updateTimeout,
    signal,
  });
  return { toolId, success: true, output: `${stdout}\n${stderr}`.trim().slice(-2000) };
}

module.exports = { canSelfUpdate, getDownloadPage, selfUpdateTool };

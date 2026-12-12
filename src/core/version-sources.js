'use strict';

const fs = require('node:fs/promises');
const { LATEST_SOURCES } = require('../config/dev-tools');

const FETCH_TIMEOUT_MS = 8000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function versionParts(value) {
  const match = String(value || '').match(/(\d+(?:\.\d+)*)/);
  return match ? match[1].split('.').map(Number) : null;
}

/** Compares dotted numeric versions. Returns -1, 0 or 1, or null when either is unreadable. */
function compareVersions(left, right, { mode = 'full' } = {}) {
  const a = versionParts(left);
  const b = versionParts(right);
  if (!a || !b) return null;
  const length = mode === 'major' ? 1 : Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const difference = (a[index] || 0) - (b[index] || 0);
    if (difference) return difference < 0 ? -1 : 1;
  }
  return 0;
}

async function fetchLatest(toolId, { fetchImpl = globalThis.fetch } = {}) {
  const source = LATEST_SOURCES[toolId];
  if (!source) return null;
  const response = await fetchImpl(source.url, {
    headers: { Accept: 'application/json', 'User-Agent': 'HexPulse' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const version = source.pick(await response.json());
  if (!version) throw new Error('Sürüm bilgisi okunamadı.');
  return version;
}

async function readCache(cachePath, now) {
  if (!cachePath) return {};
  try {
    const data = JSON.parse(await fs.readFile(cachePath, 'utf8'));
    if (!data || typeof data !== 'object' || typeof data.entries !== 'object') return {};
    return Object.fromEntries(Object.entries(data.entries).filter(([toolId, entry]) => (
      Object.hasOwn(LATEST_SOURCES, toolId)
      && typeof entry?.version === 'string'
      && Number.isFinite(entry.checkedAt)
      && now - entry.checkedAt < CACHE_TTL_MS
    )));
  } catch {
    return {};
  }
}

async function writeCache(cachePath, entries) {
  if (!cachePath) return;
  try {
    await fs.writeFile(cachePath, JSON.stringify({ entries }), 'utf8');
  } catch {
    // A missing cache only means the next check goes to the network again.
  }
}

/**
 * Reads the newest release of each known tool from its official source and
 * compares it with the installed versions. Results are cached for six hours.
 */
async function checkLatestVersions(tools = [], {
  cachePath = null,
  force = false,
  fetchImpl = globalThis.fetch,
  now = Date.now(),
} = {}) {
  const cached = force ? {} : await readCache(cachePath, now);
  const entries = { ...cached };
  const errors = {};
  const toolIds = Object.keys(LATEST_SOURCES);
  await Promise.all(toolIds.filter((toolId) => !cached[toolId]).map(async (toolId) => {
    try {
      entries[toolId] = { version: await fetchLatest(toolId, { fetchImpl }), checkedAt: now };
    } catch (error) {
      errors[toolId] = error?.name === 'TimeoutError' ? 'Zaman aşımı.' : (error?.message || 'Kontrol edilemedi.');
    }
  }));
  if (Object.keys(entries).length !== Object.keys(cached).length) await writeCache(cachePath, entries);

  const installed = new Map(tools.filter((tool) => tool?.installed).map((tool) => [tool.id, tool.version]));
  const results = {};
  for (const toolId of toolIds) {
    const latest = entries[toolId]?.version || null;
    const current = installed.get(toolId);
    const comparison = latest && current ? compareVersions(current, latest, { mode: LATEST_SOURCES[toolId].compare }) : null;
    results[toolId] = {
      latest,
      outdated: comparison === null ? null : comparison < 0,
      error: errors[toolId] || null,
    };
  }
  return { results, checkedAt: new Date(now).toISOString() };
}

module.exports = { compareVersions, checkLatestVersions, fetchLatest, CACHE_TTL_MS };

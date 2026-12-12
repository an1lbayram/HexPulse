'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { compareVersions, checkLatestVersions, CACHE_TTL_MS } = require('../../src/core/version-sources');
const { LATEST_SOURCES, DOWNLOAD_PAGES, SELF_UPDATES } = require('../../src/config/dev-tools');

const RESPONSES = {
  'https://nodejs.org/dist/index.json': [{ version: 'v25.1.0', lts: false }, { version: 'v24.11.0', lts: 'Krypton' }],
  'https://registry.npmjs.org/npm/latest': { version: '11.6.2' },
  'https://registry.npmjs.org/yarn/latest': { version: '1.22.22' },
  'https://endoflife.date/api/python.json': [{ cycle: '3.14', latest: '3.14.0' }],
  'https://pypi.org/pypi/pip/json': { info: { version: '25.3' } },
  'https://pypi.org/pypi/pipx/json': { info: { version: '1.8.0' } },
  'https://api.adoptium.net/v3/info/available_releases': { most_recent_lts: 25 },
  'https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json': {
    'releases-index': [{ 'support-phase': 'preview', 'latest-sdk': '11.0.100-preview.1' }, { 'support-phase': 'active', 'latest-sdk': '10.0.100' }],
  },
  'https://api.github.com/repos/git-for-windows/git/releases/latest': { tag_name: 'v2.51.2.windows.1' },
  'https://update.code.visualstudio.com/api/releases/stable': ['1.106.0', '1.105.1'],
  'https://api.github.com/repos/chocolatey/choco/releases/latest': { tag_name: '2.5.1' },
  'https://api.github.com/repos/microsoft/winget-cli/releases/latest': { tag_name: 'v1.12.350' },
};

function fakeFetch(calls = []) {
  return async (url, options) => {
    calls.push(url);
    assert.equal(options.headers['User-Agent'], 'HexPulse');
    if (!Object.hasOwn(RESPONSES, url)) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => RESPONSES[url] };
  };
}

test('versions compare numerically and by major line when asked', () => {
  assert.equal(compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(compareVersions('v22.1.0', '22.1'), 0);
  assert.equal(compareVersions('17.0.12', '21'), -1);
  assert.equal(compareVersions('21.0.5', '21', { mode: 'major' }), 0);
  assert.equal(compareVersions('Bilinmiyor', '1.0'), null);
});

test('latest versions come from each official source and mark outdated tools', async () => {
  const calls = [];
  const { results } = await checkLatestVersions([
    { id: 'node', installed: true, version: '22.11.0' },
    { id: 'npm', installed: true, version: '11.6.2' },
    { id: 'java', installed: true, version: '25.0.1' },
    { id: 'dotnet', installed: true, version: '8.0.404' },
    { id: 'git', installed: true, version: '2.51.2' },
    { id: 'python', installed: false, version: null },
  ], { fetchImpl: fakeFetch(calls) });

  assert.equal(calls.length, Object.keys(LATEST_SOURCES).length);
  assert.deepEqual(results.node, { latest: '24.11.0', outdated: true, error: null });
  assert.deepEqual(results.npm, { latest: '11.6.2', outdated: false, error: null });
  assert.deepEqual(results.java, { latest: '25', outdated: false, error: null });
  assert.equal(results.dotnet.latest, '10.0.100');
  assert.equal(results.dotnet.outdated, true);
  assert.equal(results.git.outdated, false);
  assert.equal(results.python.latest, '3.14.0');
  assert.equal(results.python.outdated, null, 'tools that are not installed are not compared');
  assert.equal(results.winget.latest, '1.12.350');
  assert.equal(results.cpp, undefined);
});

test('latest versions are cached for six hours and failures are reported per tool', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hexpulse-latest-'));
  const cachePath = path.join(directory, 'latest.json');
  const now = Date.UTC(2026, 0, 1);
  const first = [];
  await checkLatestVersions([], { cachePath, fetchImpl: fakeFetch(first), now });
  assert.equal(first.length, Object.keys(LATEST_SOURCES).length);

  const second = [];
  const cached = await checkLatestVersions([], { cachePath, fetchImpl: fakeFetch(second), now: now + 1000 });
  assert.equal(second.length, 0);
  assert.equal(cached.results.vscode.latest, '1.106.0');

  const failing = async () => { throw new Error('offline'); };
  const expired = await checkLatestVersions([], { cachePath, fetchImpl: failing, now: now + CACHE_TTL_MS + 1 });
  assert.equal(expired.results.node.latest, null);
  assert.equal(expired.results.node.error, 'offline');

  const forced = [];
  await checkLatestVersions([], { cachePath, force: true, fetchImpl: fakeFetch(forced), now: now + 2000 });
  assert.equal(forced.length, Object.keys(LATEST_SOURCES).length);
  await fs.rm(directory, { recursive: true, force: true });
});

test('download pages and self-update commands are fixed https and package-manager entries', () => {
  for (const url of Object.values(DOWNLOAD_PAGES)) assert.match(url, /^https:\/\/[a-z0-9.-]+\//);
  for (const source of Object.values(LATEST_SOURCES)) assert.match(source.url, /^https:\/\//);
  assert.deepEqual(Object.keys(SELF_UPDATES).sort(), ['npm', 'pip', 'pipx', 'yarn']);
});

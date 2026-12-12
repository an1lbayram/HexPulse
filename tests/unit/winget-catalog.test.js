'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const { EventEmitter } = require('node:events');

const catalogPath = require.resolve('../../src/core/winget-catalog');
function loadCatalog() {
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === './logger' && parent?.filename === catalogPath) return { info() {}, warn() {}, error() {} };
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[catalogPath];
    return require(catalogPath);
  } finally {
    Module._load = originalLoad;
  }
}
const catalog = loadCatalog();
const { parseWingetSearchOutput, parseWingetListOutput } = require('../../src/core/winget-parser');

const searchRow = (values) => values[0].padEnd(28) + values[1].padEnd(32) + values[2].padEnd(12) + values[3];
const listRow = (values) => values[0].padEnd(28) + values[1].padEnd(44) + values[2].padEnd(12) + values[3].padEnd(12) + values[4];

const SEARCH_OUTPUT = [
  '   - \r   \\ \r',
  searchRow(['Name', 'Id', 'Version', 'Source']),
  '-'.repeat(80),
  searchRow(['Visual Studio Code', 'Microsoft.VisualStudioCode', '1.106.0', 'winget']),
  searchRow(['Visual Studio Code', 'XP9KHM4BK9FZ7Q', 'Unknown', 'msstore']),
  searchRow(['Some Very Long Tool', 'Vendor.SomeVeryLongPackage…', '1.0', 'winget']),
  '<additional entries truncated due to result limit>',
].join('\r\n');

const LIST_OUTPUT = [
  listRow(['Ad', 'Kimlik', 'Sürüm', 'Mevcut', 'Kaynak']),
  '-'.repeat(100),
  listRow(['Git', 'Git.Git', '2.50.0', '2.51.2', 'winget']),
  listRow(['Old Game', 'ARP\\Machine\\X64\\{1234-ABCD}', '1.0', '', '']),
  listRow(['Calculator', 'Microsoft.WindowsCalculator_8wekyb3d8bbwe', '11.2', '', '']),
].join('\n');

test('search output keeps valid ids with their source and skips shortened ones', () => {
  const parsed = parseWingetSearchOutput(SEARCH_OUTPUT);
  assert.deepEqual(parsed.packages, [
    { name: 'Visual Studio Code', id: 'Microsoft.VisualStudioCode', version: '1.106.0', source: 'winget' },
    { name: 'Visual Studio Code', id: 'XP9KHM4BK9FZ7Q', version: 'Unknown', source: 'msstore' },
  ]);
  assert.equal(parsed.truncated, 1);
});

test('installed list reads localized headers and local ids', () => {
  const parsed = parseWingetListOutput(LIST_OUTPUT);
  assert.deepEqual(parsed.packages.map((item) => [item.id, item.available, item.source]), [
    ['Git.Git', '2.51.2', 'winget'],
    ['ARP\\Machine\\X64\\{1234-ABCD}', '', ''],
    ['Microsoft.WindowsCalculator_8wekyb3d8bbwe', '', ''],
  ]);
});

test('search, install and uninstall commands are fixed and validated', async () => {
  assert.equal(catalog.isValidSearchQuery('visual studio'), true);
  assert.equal(catalog.isValidSearchQuery('C#'), true);
  assert.equal(catalog.isValidSearchQuery('-o evil'), false);
  assert.equal(catalog.isValidSearchQuery('a'), false);
  assert.equal(catalog.isValidSearchQuery('code; rm'), false);
  assert.deepEqual(catalog.buildSearchArgs(' code '), [
    'search', '--query', 'code', '--count', '50', '--accept-source-agreements', '--disable-interactivity',
  ]);
  assert.deepEqual(catalog.buildInstallArgs({ id: 'Git.Git', source: 'winget' }), [
    'install', '--id', 'Git.Git', '--exact', '--silent', '--accept-package-agreements',
    '--accept-source-agreements', '--disable-interactivity', '--source', 'winget',
  ]);
  assert.throws(() => catalog.buildInstallArgs({ id: '--override', source: 'winget' }), /geçersiz/);
  assert.deepEqual(catalog.buildUninstallArgs({ id: 'ARP\\Machine\\X64\\{1234}' }), [
    'uninstall', '--id', 'ARP\\Machine\\X64\\{1234}', '--exact', '--silent',
    '--accept-source-agreements', '--disable-interactivity',
  ]);
  assert.throws(() => catalog.buildUninstallArgs({ id: '-h' }), /geçersiz/);
  assert.throws(() => catalog.buildUninstallArgs({ id: 'A"B' }), /geçersiz/);

  const calls = [];
  const exec = async (command, args) => { calls.push([command, args]); return { stdout: SEARCH_OUTPUT }; };
  const results = await catalog.searchPackages('code', { platform: 'win32', exec });
  assert.equal(calls[0][0], 'winget.exe');
  assert.deepEqual(results.map((item) => item.key), ['winget:Microsoft.VisualStudioCode', 'msstore:XP9KHM4BK9FZ7Q']);
  await assert.rejects(catalog.searchPackages('code', { platform: 'linux', exec }), /yalnızca Windows/);

  const noMatch = async () => { const error = new Error('exit 1'); error.code = 1; error.stdout = 'No package found matching input criteria.'; throw error; };
  assert.deepEqual(await catalog.searchPackages('zzzz', { platform: 'win32', exec: noMatch }), []);

  const listed = await catalog.listInstalled({ platform: 'win32', exec: async () => ({ stdout: LIST_OUTPUT }) });
  assert.equal(listed.packages[1].key, 'local:ARP\\Machine\\X64\\{1234-ABCD}');
});

test('backup files are read as winget exports before an import is offered', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hexpulse-backup-'));
  const good = path.join(directory, 'good.json');
  await fs.writeFile(good, '\uFEFF' + JSON.stringify({
    Sources: [{ Packages: [{ PackageIdentifier: 'Git.Git' }, { PackageIdentifier: 'Microsoft.VisualStudioCode' }] }],
  }));
  assert.deepEqual(await catalog.readImportFile(good), { ids: ['Git.Git', 'Microsoft.VisualStudioCode'] });

  const empty = path.join(directory, 'empty.json');
  await fs.writeFile(empty, JSON.stringify({ Sources: [] }));
  await assert.rejects(catalog.readImportFile(empty), /paket bulunamadı/);
  const broken = path.join(directory, 'broken.json');
  await fs.writeFile(broken, '{');
  await assert.rejects(catalog.readImportFile(broken), /okunamadı/);
  await assert.rejects(catalog.readImportFile(path.join(directory, 'list.txt')), /yolu geçersiz/);
  await assert.rejects(catalog.readImportFile('relative.json'), /yolu geçersiz/);
  await fs.rm(directory, { recursive: true, force: true });

  assert.deepEqual(catalog.buildImportArgs('C:\\b.json').slice(0, 4), ['import', '--import-file', 'C:\\b.json', '--ignore-unavailable']);
  assert.deepEqual(catalog.buildExportArgs('C:\\b.json').slice(0, 3), ['export', '--output', 'C:\\b.json']);
});

function fakeChild(script) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  child.kill = () => { child.killed = true; process.nextTick(() => child.emit('close', null)); };
  process.nextTick(() => script(child));
  return child;
}

test('winget runs forward readable lines, fail with the last lines and can be cancelled', async () => {
  const lines = [];
  const ok = await catalog.runWinget(['install'], {
    onOutput: (line) => lines.push(line),
    spawnImpl: (command, args, options) => {
      assert.equal(command, 'winget.exe');
      assert.equal(options.shell, false);
      return fakeChild((child) => {
        child.stdout.emit('data', Buffer.from('Found Git [Git.Git]\r\n  ██████▒▒▒  40%\r  -  \rSuccessfully installed\r\n'));
        child.emit('close', 0);
      });
    },
  });
  assert.deepEqual(ok, { success: true, code: 0 });
  assert.deepEqual(lines, ['Found Git [Git.Git]', 'Successfully installed']);

  await assert.rejects(catalog.runWinget(['install'], {
    spawnImpl: () => fakeChild((child) => {
      child.stdout.emit('data', Buffer.from('Installer failed with exit code: 1603\n'));
      child.emit('close', 1);
    }),
  }), /1603/);

  const controller = new AbortController();
  const running = catalog.runWinget(['import'], {
    signal: controller.signal,
    spawnImpl: () => fakeChild(() => {}),
  });
  controller.abort();
  await assert.rejects(running, (error) => error.cancelled === true);
});

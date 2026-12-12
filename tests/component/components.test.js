'use strict';

const assert = require('node:assert/strict');
const fsSync = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const esbuild = require('esbuild');

const moduleCache = new Map();

// Loads a UI module the way Vite would: JSX is compiled, and local .js/.jsx
// imports are loaded once so components share one i18n context.
function loadModuleSync(absolutePath, imports = null) {
  if (!imports && moduleCache.has(absolutePath)) return moduleCache.get(absolutePath).exports;
  const loadedModule = { exports: {} };
  if (!imports) moduleCache.set(absolutePath, loadedModule);
  const source = fsSync.readFileSync(absolutePath, 'utf8');
  const { code } = esbuild.transformSync(source, { loader: 'jsx', format: 'cjs' });
  const nativeRequire = createRequire(absolutePath);
  const localRequire = (specifier) => {
    if (imports && Object.hasOwn(imports, specifier)) return imports[specifier];
    if (specifier.startsWith('.') && /\.jsx?$/.test(specifier)) {
      return loadModuleSync(path.resolve(path.dirname(absolutePath), specifier));
    }
    return nativeRequire(specifier);
  };
  new Function('require', 'module', 'exports', 'React', code)(localRequire, loadedModule, loadedModule.exports, React);
  return loadedModule.exports;
}

const uiPath = (relativePath) => path.join(__dirname, '..', '..', 'src', 'ui', relativePath);

async function loadComponent(relativePath, imports = null) {
  return loadModuleSync(uiPath(relativePath), imports).default;
}

async function loadApp() {
  return loadComponent('App.jsx');
}

function renderApp(App, hasDesktopBridge, language = null) {
  const previousWindow = global.window;
  const localStorage = { getItem: () => language, setItem() {} };
  if (hasDesktopBridge) global.window = { hexpulse: {}, localStorage };
  else if (language) global.window = { localStorage };
  else delete global.window;

  try {
    return renderToStaticMarkup(React.createElement(App));
  } finally {
    if (previousWindow === undefined) delete global.window;
    else global.window = previousWindow;
  }
}

test('updates table presents empty state and selected update controls', async () => {
  const UpdatesTable = await loadComponent('components/UpdatesTable.jsx');
  const empty = renderToStaticMarkup(React.createElement(UpdatesTable, {
    updates: [], selectedSet: new Set(), busy: false, onToggle() {}, onToggleAll() {}, onUpdate() {},
  }));
  assert.match(empty, /Tarama başlattığınızda/);

  const table = renderToStaticMarkup(React.createElement(UpdatesTable, {
    updates: [{ id: 'winget:Vendor.Product', name: 'Editor', packageId: 'Vendor.Product', version: '1.0', available: '2.0', provider: 'winget' }],
    selectedSet: new Set(['winget:Vendor.Product']),
    busy: false,
    onToggle() {},
    onToggleAll() {},
    onUpdate() {},
  }));
  assert.match(table, /Vendor\.Product/);
  assert.match(table, /Winget/);
  assert.match(table, /Seçilenleri güncelle/);
  assert.match(table, /checked=""/);
});

test('operation panel communicates progress and update failure details', async () => {
  const OperationStatus = await loadComponent('components/OperationStatus.jsx');
  const markup = renderToStaticMarkup(React.createElement(OperationStatus, {
    busy: true,
    progress: {
      phase: 'update',
      packageName: 'Works App',
      packageId: 'Vendor.Works',
      provider: 'winget',
      packagePercent: 50,
      completed: 1,
      current: 2,
      total: 2,
      startedAt: Date.now() - 60000,
    },
    completedUpdates: [{ packageName: 'Ready App', packageId: 'Vendor.Ready', provider: 'pip', success: true }],
    summary: { succeeded: 1, failed: 1, errors: [{ packageId: 'Vendor.Product', error: 'Install failed' }] },
  }));
  assert.match(markup, /Güncelleme tamamlandı/);
  assert.match(markup, /75%/);
  assert.match(markup, /Güncelleniyor:.*Works App/);
  assert.match(markup, /Tahmini bitiş/);
  assert.match(markup, /Ready App.*Güncellendi/);
  assert.match(markup, /Vendor\.Product: Install failed/);
  assert.match(markup, /has-errors/);
  assert.doesNotMatch(markup, /İptal et/);
});

test('operation panel offers cancel while an update batch runs', async () => {
  const OperationStatus = await loadComponent('components/OperationStatus.jsx');
  const running = renderToStaticMarkup(React.createElement(OperationStatus, {
    busy: true,
    progress: { phase: 'update-start', packageId: 'Vendor.Works', completed: 0, total: 2, startedAt: Date.now() },
    onCancel() {},
  }));
  assert.match(running, /İptal et/);

  const cancelling = renderToStaticMarkup(React.createElement(OperationStatus, {
    busy: true,
    progress: { phase: 'update-cancelling', completed: 0, total: 2, startedAt: Date.now() },
    onCancel() {},
    cancelling: true,
  }));
  assert.match(cancelling, /İptal ediliyor/);
  assert.match(cancelling, /disabled=""/);
});

test('application renders the initial scan and maintenance dashboard', async () => {
  const App = await loadApp();
  const markup = renderApp(App, true);
  assert.match(markup, /HexPulse/);
  assert.match(markup, /Şimdi tara/);
  assert.match(markup, /Güncellemeler/);
  assert.match(markup, /Geliştirici araçları/);
  assert.match(markup, /Created by <span class="credit-name">an1lbayram<\/span>/);
  assert.match(markup, /data-testid="credit-link-header"/);
  assert.match(markup, /data-testid="credit-link-footer"/);
  assert.match(markup, /href="https:\/\/an1lbayram\.vercel\.app"/);
  assert.match(markup, /aria-label="Sayfanın başına dön"/);
  assert.match(markup, /scroll-up-button/);
});

test('application stays visible in a browser without the Electron bridge', async () => {
  const App = await loadApp();
  const markup = renderApp(App, false);
  assert.match(markup, /Güncellemeler/);
  assert.match(markup, /Tarama ve güncelleme işlemleri yalnızca Windows masaüstü uygulamasında kullanılabilir/);
  assert.match(markup, /disabled=""/);
});

test('public site renders the product page with a download link', async () => {
  const Landing = await loadComponent('Landing.jsx', {
    './components/CreditLink.jsx': await loadComponent('components/CreditLink.jsx'),
  });
  const markup = renderToStaticMarkup(React.createElement(Landing));
  assert.match(markup, /Windows için indir/);
  assert.match(markup, /data-testid="download-link"/);
  assert.match(markup, /href="https:\/\/github\.com\/an1lbayram\/HexPulse\/releases\/latest"/);
  assert.match(markup, /Tek listede tüm güncellemeler/);
  assert.doesNotMatch(markup, /Şimdi tara/);
});

test('application offers store, installed apps and backup tabs and switches to English', async () => {
  const App = await loadApp();
  const turkish = renderApp(App, true);
  assert.match(turkish, /role="tablist"/);
  assert.match(turkish, />Mağaza</);
  assert.match(turkish, />Yüklü uygulamalar</);
  assert.match(turkish, />Yedek</);
  assert.match(turkish, /Listeyi yükle/);
  assert.match(turkish, /Dosya seç ve kur/);
  assert.match(turkish, />EN</);

  const english = renderApp(App, true, 'en');
  assert.match(english, /Scan now/);
  assert.match(english, />Store</);
  assert.match(english, /Installed apps/);
  assert.match(english, /Choose file and install/);
  assert.doesNotMatch(english, /Şimdi tara/);
  assert.match(english, />TR</);
});

test('every interface text exists in Turkish and English', async () => {
  const { MESSAGES, translate } = loadModuleSync(uiPath('i18n.js'));
  assert.deepEqual(Object.keys(MESSAGES.en).sort(), Object.keys(MESSAGES.tr).sort());
  assert.equal(translate('en', 'filter.shown', { shown: 2, total: 5 }), 'Showing 2 of 5');
  assert.equal(translate('de', 'hero.scan'), 'Şimdi tara');
});

test('developer tools show the newest version and the right action for each tool', async () => {
  const DeveloperTools = await loadComponent('components/DeveloperTools.jsx');
  const markup = renderToStaticMarkup(React.createElement(DeveloperTools, {
    tools: [
      { id: 'node', name: 'Node.js', installed: true, version: '22.11.0' },
      { id: 'npm', name: 'npm', installed: true, version: '10.9.0' },
      { id: 'git', name: 'Git', installed: true, version: '2.51.2' },
      { id: 'java', name: 'Java', installed: false, version: null },
    ],
    latest: {
      checkedAt: '2026-12-12T10:00:00.000Z',
      results: {
        node: { latest: '24.11.0', outdated: true, error: null },
        npm: { latest: '11.6.2', outdated: true, error: null },
        git: { latest: '2.51.2', outdated: false, error: null },
        java: { latest: '25', outdated: null, error: null },
      },
    },
    onCheckLatest() {},
    onSelfUpdate() {},
    onOpenDownload() {},
  }));
  assert.match(markup, /Yeni sürüm: 24\.11\.0/);
  assert.match(markup, /Güncel · 2\.51\.2/);
  assert.match(markup, /En son sürümleri denetle/);
  assert.equal((markup.match(/>Güncelle</g) || []).length, 1, 'only npm updates itself');
  assert.equal((markup.match(/İndirme sayfası/g) || []).length, 2, 'outdated Node.js and missing Java link to downloads');
  assert.match(markup, /is-outdated/);
});

test('store, installed apps and backup panels render their actions', async () => {
  const StorePanel = await loadComponent('components/StorePanel.jsx');
  const store = renderToStaticMarkup(React.createElement(StorePanel, {
    results: [
      { key: 'winget:Git.Git', id: 'Git.Git', name: 'Git', version: '2.51.2', source: 'winget' },
      { key: 'msstore:XP9KHM4BK9FZ7Q', id: 'XP9KHM4BK9FZ7Q', name: 'Visual Studio Code', version: 'Unknown', source: 'msstore' },
    ],
    installingKey: 'winget:Git.Git',
    onSearch() {},
    onInstall() {},
  }));
  assert.match(store, /Kuruluyor…/);
  assert.match(store, />Kur</);
  assert.match(store, /Microsoft Store/);
  assert.match(store, /lisans sözleşmesi/);
  assert.match(renderToStaticMarkup(React.createElement(StorePanel, { results: [] })), /Sonuç bulunamadı/);

  const InstalledApps = await loadComponent('components/InstalledApps.jsx');
  const installed = renderToStaticMarkup(React.createElement(InstalledApps, {
    list: {
      truncated: 1,
      packages: [
        { key: 'winget:Git.Git', id: 'Git.Git', name: 'Git', version: '2.50.0', available: '2.51.2', source: 'winget' },
        { key: 'local:ARP\\Machine\\X64\\Game', id: 'ARP\\Machine\\X64\\Game', name: 'Game', version: '1.0', available: '', source: '' },
      ],
    },
    onLoad() {},
    onUninstall() {},
  }));
  assert.match(installed, /Listeyi yenile/);
  assert.match(installed, /Güncelleme var: 2\.51\.2/);
  assert.match(installed, />Yerel</);
  assert.equal((installed.match(/>Kaldır</g) || []).length, 2);
  assert.match(installed, /1 uygulamanın kimliği kısaltıldığı/);

  const BackupPanel = await loadComponent('components/BackupPanel.jsx');
  const backup = renderToStaticMarkup(React.createElement(BackupPanel, { running: 'export', onExport() {}, onImport() {} }));
  assert.match(backup, /Kaydediliyor…/);
  assert.match(backup, /Dosya seç ve kur/);
});

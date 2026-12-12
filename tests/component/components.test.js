'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { createRequire } = require('node:module');
const test = require('node:test');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const esbuild = require('esbuild');

async function loadComponent(relativePath, imports = {}) {
  const absolutePath = path.join(__dirname, '..', '..', 'src', 'ui', relativePath);
  const source = await fs.readFile(absolutePath, 'utf8');
  const transformed = await esbuild.transform(source, { loader: 'jsx', format: 'cjs' });
  const loadedModule = { exports: {} };
  const nativeRequire = createRequire(absolutePath);
  const localRequire = (specifier) => Object.hasOwn(imports, specifier) ? imports[specifier] : nativeRequire(specifier);
  new Function('require', 'module', 'exports', 'React', transformed.code)(localRequire, loadedModule, loadedModule.exports, React);
  return loadedModule.exports.default;
}

async function loadApp() {
  return loadComponent('App.jsx', {
    './components/ActivityLog.jsx': await loadComponent('components/ActivityLog.jsx'),
    './components/DeveloperTools.jsx': await loadComponent('components/DeveloperTools.jsx'),
    './components/OperationStatus.jsx': await loadComponent('components/OperationStatus.jsx'),
    './components/UpdatesTable.jsx': await loadComponent('components/UpdatesTable.jsx'),
    './components/CreditLink.jsx': await loadComponent('components/CreditLink.jsx'),
  });
}

function renderApp(App, hasDesktopBridge) {
  const previousWindow = global.window;
  if (hasDesktopBridge) global.window = { hexpulse: {} };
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

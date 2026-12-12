'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

const configPath = require.resolve('../../forge.config.js');
const FuseV1Options = {
  RunAsNode: 'RunAsNode',
  EnableCookieEncryption: 'EnableCookieEncryption',
  EnableNodeOptionsEnvironmentVariable: 'EnableNodeOptionsEnvironmentVariable',
  EnableNodeCliInspectArguments: 'EnableNodeCliInspectArguments',
  EnableEmbeddedAsarIntegrityValidation: 'EnableEmbeddedAsarIntegrityValidation',
  OnlyLoadAppFromAsar: 'OnlyLoadAppFromAsar',
};

// Load the config with stand-ins for the Forge packages so the shape can be
// checked without installing them.
function loadConfig() {
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (parent?.filename === configPath) {
      if (request === '@electron-forge/plugin-fuses') {
        return { FusesPlugin: class { constructor(options) { this.options = options; } } };
      }
      if (request === '@electron/fuses') return { FuseV1Options, FuseVersion: { V1: '1' } };
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[configPath];
    return require(configPath);
  } finally {
    Module._load = originalLoad;
    delete require.cache[configPath];
  }
}

test('forge builds a HexPulse Squirrel installer and publishes draft GitHub releases', () => {
  const config = loadConfig();
  assert.equal(config.packagerConfig.name, 'HexPulse');
  assert.equal(config.packagerConfig.asar, true);
  assert.equal(config.makers.length, 1);
  assert.equal(config.makers[0].name, '@electron-forge/maker-squirrel');
  assert.equal(config.makers[0].config.setupExe, 'HexPulse-Setup.exe');
  assert.deepEqual(config.publishers[0].config.repository, { owner: 'an1lbayram', name: 'HexPulse' });
  assert.equal(config.publishers[0].config.draft, true);
});

test('packaged app keeps the runtime files and hardens the binary with fuses', () => {
  const config = loadConfig();
  const ignored = (file) => config.packagerConfig.ignore.some((pattern) => pattern.test(file));
  for (const file of ['/src/main.js', '/src/preload.js', '/src/core/updater.js', '/dist/index.html', '/package.json', '/LICENSE']) {
    assert.equal(ignored(file), false, `${file} must ship`);
  }
  for (const file of ['/tests/unit/security.test.js', '/src/ui/App.jsx', '/.github/workflows/ci.yml', '/vite.config.js', '/index.html', '/.git/config', '/.gitignore']) {
    assert.equal(ignored(file), true, `${file} must not ship`);
  }

  const fuses = config.plugins[0].options;
  assert.equal(fuses.RunAsNode, false);
  assert.equal(fuses.EnableNodeOptionsEnvironmentVariable, false);
  assert.equal(fuses.EnableNodeCliInspectArguments, false);
  assert.equal(fuses.EnableEmbeddedAsarIntegrityValidation, true);
  assert.equal(fuses.OnlyLoadAppFromAsar, true);
});

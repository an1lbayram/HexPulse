'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const npm = require('../../src/core/providers/npm');
const pip = require('../../src/core/providers/pip');
const vscode = require('../../src/core/providers/vscode');
const { isPackageName } = require('../../src/core/providers/command');

test('npm outdated JSON is mapped to provider update candidates', () => {
  assert.deepEqual(npm.parseOutdated(JSON.stringify({
    eslint: { current: '8.0.0', wanted: '8.1.0', latest: '9.0.0' },
  })), [{
    id: 'npm:eslint',
    name: 'eslint',
    packageId: 'eslint',
    version: '8.0.0',
    available: '9.0.0',
    provider: 'npm',
  }]);
});

test('pip and VS Code parsers preserve installed versions and reject malformed entries', () => {
  assert.equal(pip.parseOutdated('[{"name":"requests","version":"2.0","latest_version":"2.1"}]')[0].available, '2.1');
  assert.throws(() => pip.parseOutdated('[{"name":"bad name"}]'), /geçersiz paket adı/);
  assert.deepEqual(vscode.parseExtensions('publisher.extension@1.2.3'), [{
    id: 'vscode:publisher.extension',
    name: 'publisher.extension',
    packageId: 'publisher.extension',
    version: '1.2.3',
    provider: 'vscode',
  }]);
  assert.throws(() => vscode.parseExtensions('../unsafe@1.0'), /geçersiz bir kimlik/);
});

test('package names allow scoped packages but reject command syntax', () => {
  assert.equal(isPackageName('@scope/package-name'), true);
  assert.equal(isPackageName('package; whoami'), false);
  assert.equal(isPackageName('--registry'), false);
});

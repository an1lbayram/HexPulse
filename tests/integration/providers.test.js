'use strict';

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');

function loadProvider(relativePath, runTool) {
  const providerPath = require.resolve(relativePath);
  const originalLoad = Module._load;
  Module._load = function load(request, parent, isMain) {
    if (request === './command' && parent?.filename === providerPath) return { runTool, isPackageName: (name) => /^[A-Za-z0-9._-]+$/.test(name) };
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    delete require.cache[providerPath];
    return require(providerPath);
  } finally {
    Module._load = originalLoad;
  }
}

test('npm and pip providers scan outdated packages and invoke safe update commands', async () => {
  const calls = [];
  const runTool = async (tool, args, options) => {
    calls.push({ tool, args, options });
    if (args[0] === 'outdated') return { stdout: '{"eslint":{"current":"8.0","latest":"9.0"}}', stderr: '' };
    if (args[0] === '-m' && args[2] === 'list') return { stdout: '[{"name":"requests","version":"2.0","latest_version":"2.1"}]', stderr: '' };
    return { stdout: 'updated', stderr: '' };
  };
  const npm = loadProvider('../../src/core/providers/npm', runTool);
  const pip = loadProvider('../../src/core/providers/pip', runTool);

  assert.equal((await npm.scan()).updates[0].id, 'npm:eslint');
  assert.equal((await pip.scan()).updates[0].id, 'pip:requests');
  assert.equal((await npm.update({ provider: 'npm', packageId: 'eslint' })).success, true);
  assert.equal((await pip.update({ provider: 'pip', packageId: 'requests' })).success, true);
  await assert.rejects(npm.update({ provider: 'npm', packageId: 'bad;command' }), /hedefi geçersiz/);
  assert.deepEqual(calls.slice(-2).map(({ args }) => args), [
    ['install', '--global', 'eslint@latest'],
    ['-m', 'pip', 'install', '--upgrade', 'requests'],
  ]);
});

test('Chocolatey provider parses outdated packages and upgrades only the selected package', async () => {
  const calls = [];
  const runTool = async (tool, args) => {
    calls.push({ tool, args });
    if (args[0] === 'outdated') return { stdout: 'git.install|2.45.0|2.46.0|false\nnodejs|20.0.0|22.0.0|true\n', stderr: '' };
    return { stdout: 'updated', stderr: '' };
  };
  const choco = loadProvider('../../src/core/providers/choco', runTool);

  const result = await choco.scan();
  assert.deepEqual(result.updates, [{
    id: 'choco:git.install',
    name: 'git.install',
    packageId: 'git.install',
    version: '2.45.0',
    available: '2.46.0',
    provider: 'choco',
  }]);
  assert.equal((await choco.update(result.updates[0])).success, true);
  assert.deepEqual(calls, [
    { tool: 'choco', args: ['outdated', '--limit-output'] },
    { tool: 'choco', args: ['upgrade', 'git.install', '--yes', '--no-progress'] },
  ]);
  await assert.rejects(choco.update({ provider: 'choco', packageId: 'bad;command' }), /hedefi geçersiz/);
});

test('Git and VS Code providers report inventory and run their update operations', async () => {
  const calls = [];
  const columns = (values) => values[0].padEnd(21) + values[1].padEnd(17) +
    values[2].padEnd(9) + values[3].padEnd(11) + values[4];
  const runTool = async (tool, args) => {
    calls.push({ tool, args });
    if (args[0] === '--version' && tool === 'git') return { stdout: 'git version 2.45.0', stderr: '' };
    if (args[0] === 'upgrade') return {
      stdout: [
        columns(['Name', 'Id', 'Version', 'Available', 'Source']),
        '---------------------------------------------------------------',
        columns(['Git', 'Git.Git', '2.45.0', '2.46.0', 'winget']),
      ].join('\n'),
      stderr: '',
    };
    if (args[0] === '--list-extensions') return { stdout: 'publisher.extension@1.2.3', stderr: '' };
    return { stdout: 'updated', stderr: '' };
  };
  const git = loadProvider('../../src/core/providers/git', runTool);
  const vscode = loadProvider('../../src/core/providers/vscode', runTool);

  const gitResult = await git.scan();
  const vscodeResult = await vscode.scan();
  assert.equal(gitResult.inventory[0].version, '2.45.0');
  assert.equal(gitResult.updates[0].available, '2.46.0');
  assert.equal(vscodeResult.inventory[0].packageId, 'publisher.extension');
  assert.match(vscodeResult.warning, /güncel olmayan eklentileri/);
  assert.equal((await git.update({ provider: 'git', packageId: 'Git.Git' })).success, true);
  assert.equal((await vscode.update()).success, true);
  assert.deepEqual(calls.slice(-2).map(({ args }) => args[0]), ['upgrade', '--update-extensions']);
});

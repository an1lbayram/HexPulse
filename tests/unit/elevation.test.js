'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { buildRelaunchCommand, relaunchAsAdmin, quotePowerShellLiteral } = require('../../src/core/elevation');

const EXE = 'C:\\Users\\Anıl\\AppData\\Local\\HexPulse\\app-1.3.0\\HexPulse.exe';

test('relaunch command starts the executable elevated through Start-Process', () => {
  const { command, args } = buildRelaunchCommand(EXE);
  assert.equal(command, 'powershell.exe');
  assert.deepEqual(args.slice(0, 3), ['-NoProfile', '-NonInteractive', '-Command']);
  assert.equal(args[3], `Start-Process -FilePath '${EXE}' -Verb RunAs -ErrorAction Stop`);
});

test('relaunch command quotes single quotes and rejects unsafe paths', () => {
  assert.equal(quotePowerShellLiteral("C:\\O'Neil\\HexPulse.exe"), "'C:\\O''Neil\\HexPulse.exe'");
  assert.match(buildRelaunchCommand("C:\\O'Neil\\HexPulse.exe").args[3], /-FilePath 'C:\\O''Neil\\HexPulse\.exe'/);
  for (const bad of ['HexPulse.exe', 'C:\\Tools\\script.ps1', 'C:\\a\nb\\HexPulse.exe', '/usr/bin/hexpulse', 42]) {
    assert.throws(() => buildRelaunchCommand(bad), /Uygulama yolu geçersiz/);
  }
});

test('relaunchAsAdmin reports whether the UAC prompt was accepted', async () => {
  const calls = [];
  const accepted = await relaunchAsAdmin({
    executablePath: EXE,
    platform: 'win32',
    run: async (command, args, options) => { calls.push({ command, args, options }); return { stdout: '' }; },
  });
  assert.deepEqual(accepted, { relaunched: true });
  assert.equal(calls[0].command, 'powershell.exe');
  assert.equal(calls[0].options.windowsHide, true);

  const declined = await relaunchAsAdmin({
    executablePath: EXE,
    platform: 'win32',
    run: async () => { throw Object.assign(new Error('The operation was canceled by the user.'), { code: 1 }); },
  });
  assert.equal(declined.relaunched, false);
  assert.match(declined.reason, /Yönetici izni verilmedi/);

  await assert.rejects(relaunchAsAdmin({ executablePath: EXE, platform: 'linux', run: async () => ({}) }), /yalnızca Windows/);
});

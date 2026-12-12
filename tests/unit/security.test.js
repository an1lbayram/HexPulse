'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { isValidPackageId, validateWingetUpgrade, buildWingetUpgradeArgs } = require('../../src/core/security');
const { IPC_CHANNELS, INVOKE_CHANNELS } = require('../../src/utils/ipcChannels');

test('winget package IDs reject shell metacharacters and oversized values', () => {
  assert.equal(isValidPackageId('Publisher.Product_1+2'), true);
  assert.equal(isValidPackageId('Publisher.Product && whoami'), false);
  assert.equal(isValidPackageId('x'.repeat(201)), false);
  assert.equal(isValidPackageId(null), false);
});

test('winget validation accepts only the exact fixed-argument upgrade command', () => {
  const validArgs = [
    'upgrade', '--id', 'Publisher.Product', '--exact', '--silent',
    '--accept-package-agreements', '--accept-source-agreements', '--disable-interactivity',
  ];
  assert.deepEqual(buildWingetUpgradeArgs('Publisher.Product'), validArgs);
  assert.equal(validateWingetUpgrade('Publisher.Product', validArgs, 'win32'), true);
  assert.equal(validateWingetUpgrade('Publisher.Product', validArgs, 'linux'), false);
  assert.equal(validateWingetUpgrade('Publisher.Product', [...validArgs, '& whoami'], 'win32'), false);
  assert.equal(validateWingetUpgrade('Publisher.Product', validArgs.filter((arg) => arg !== '--silent'), 'win32'), false);
  assert.equal(validateWingetUpgrade('Other.Product', validArgs, 'win32'), false);
});

test('renderer invoke channels exclude progress events and contain no duplicates', () => {
  assert.equal(INVOKE_CHANNELS.includes(IPC_CHANNELS.TOOLS_PROGRESS), false);
  assert.equal(new Set(INVOKE_CHANNELS).size, INVOKE_CHANNELS.length);
});

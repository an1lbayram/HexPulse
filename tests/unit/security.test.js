'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { isValidPackageId, validateWingetUpgrade } = require('../../src/core/security');
const { IPC_CHANNELS, INVOKE_CHANNELS } = require('../../src/utils/ipcChannels');

test('winget package IDs reject shell metacharacters and oversized values', () => {
  assert.equal(isValidPackageId('Publisher.Product_1+2'), true);
  assert.equal(isValidPackageId('Publisher.Product && whoami'), false);
  assert.equal(isValidPackageId('x'.repeat(201)), false);
  assert.equal(isValidPackageId(null), false);
});

test('winget validation accepts only the exact fixed-argument upgrade command', () => {
  const validArgs = ['upgrade', '--id', 'Publisher.Product', '--exact', '--accept-source-agreements', '--disable-interactivity'];
  assert.equal(validateWingetUpgrade('Publisher.Product', validArgs), process.platform === 'win32');
  assert.equal(validateWingetUpgrade('Publisher.Product', [...validArgs, '& whoami']), false);
  assert.equal(validateWingetUpgrade('Other.Product', validArgs), false);
});

test('renderer invoke channels exclude progress events and contain no duplicates', () => {
  assert.equal(INVOKE_CHANNELS.includes(IPC_CHANNELS.TOOLS_PROGRESS), false);
  assert.equal(new Set(INVOKE_CHANNELS).size, INVOKE_CHANNELS.length);
});

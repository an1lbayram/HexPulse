'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { parseWingetOutput } = require('../../src/core/winget-parser');

const row = (values) => values[0].padEnd(24) + values[1].padEnd(28) + values[2].padEnd(10) + values[3].padEnd(11) + values[4];

test('only the first winget table is parsed and footers are ignored', () => {
  const output = [
    row(['Name', 'Id', 'Version', 'Available', 'Source']),
    '-'.repeat(80),
    row(['Example Editor', 'Vendor.Editor', '1.0', '2.0', 'winget']),
    row(['Another Tool', 'Vendor.Tool', '3.1.0', '3.2.0', 'winget']),
    '2 upgrades available.',
    '',
    'The following packages have an upgrade available, but require explicit targeting for upgrade:',
    row(['Name', 'Id', 'Version', 'Available', 'Source']),
    '-'.repeat(80),
    row(['Pinned App', 'Vendor.Pinned', '1.0', '1.1', 'winget']),
  ].join('\r\n');

  const parsed = parseWingetOutput(output);
  assert.deepEqual(parsed.apps.map((app) => app.id), ['Vendor.Editor', 'Vendor.Tool']);
  assert.equal(parsed.truncated, 0);
});

test('a localized footer without a blank line is not read as a package', () => {
  const output = [
    row(['Ad', 'Kimlik', 'Sürüm', 'Kullanılabilir', 'Kaynak']),
    '-'.repeat(80),
    row(['Example Editor', 'Vendor.Editor', '1.0', '2.0', 'winget']),
    '1 yükseltme kullanılabilir.',
  ].join('\n');

  assert.deepEqual(parseWingetOutput(output).apps.map((app) => app.id), ['Vendor.Editor']);
});

test('rows with shortened IDs are counted and skipped', () => {
  const output = [
    row(['Name', 'Id', 'Version', 'Available', 'Source']),
    '-'.repeat(80),
    row(['Long Name App', 'Vendor.VeryLongProductN…', '1.0', '2.0', 'winget']),
    row(['Example Editor', 'Vendor.Editor', '1.0', '2.0', 'winget']),
  ].join('\n');

  const parsed = parseWingetOutput(output);
  assert.deepEqual(parsed.apps.map((app) => app.id), ['Vendor.Editor']);
  assert.equal(parsed.truncated, 1);
});

test('output without a table returns no packages', () => {
  assert.deepEqual(parseWingetOutput('No installed package found matching input criteria.').apps, []);
});

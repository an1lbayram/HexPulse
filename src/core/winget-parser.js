'use strict';

// Winget's table is whitespace aligned; preserve package IDs and versions even
// when the display name contains spaces.
function parseWingetOutput(output = '') {
  const lines = String(output).replace(/\r/g, '').split('\n');
  const separator = lines.findIndex((line) => /^\s*-{5,}\s*$/.test(line));
  if (separator < 0) return { apps: [], raw: String(output) };
  const header = lines[separator - 1] || '';
  const starts = [...header.matchAll(/\S+/g)].map((match) => match.index);
  const columns = starts.map((start, index) => ({ start, end: starts[index + 1] ?? Infinity }));
  const apps = [];
  for (const line of lines.slice(separator + 1)) {
    if (!line.trim() || /\b\d+\s+upgrades? available\b/i.test(line)) continue;
    const values = columns.map(({ start, end }) => line.slice(start, end).trim());
    if (values.length >= 4 && values[0] && values[1] && values[2] && values[3]) {
      apps.push({ name: values[0], id: values[1], version: values[2], available: values[3], source: values[4] || '' });
    }
  }
  return { apps, raw: String(output) };
}

module.exports = { parseWingetOutput, parseWingetUpgradeOutput: parseWingetOutput };

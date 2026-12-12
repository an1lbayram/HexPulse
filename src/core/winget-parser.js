'use strict';

// Winget prints whitespace-aligned tables. Only the first table lists packages
// that `winget upgrade` will act on; anything after it (footer lines, the
// "require explicit targeting" table, unknown-version notes) is not parsed as
// package rows. Winget may shorten long names or IDs with an ellipsis; a
// shortened ID cannot be upgraded, so such rows are counted and skipped.
const SEPARATOR = /^\s*-{5,}\s*$/;
const ELLIPSIS = /…|\.\.\.$/;
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;

function parseWingetOutput(output = '') {
  const raw = String(output);
  const lines = raw.replace(/\r/g, '').split('\n');
  const separator = lines.findIndex((line) => SEPARATOR.test(line));
  if (separator < 0) return { apps: [], raw, truncated: 0 };
  const header = lines[separator - 1] || '';
  const starts = [...header.matchAll(/\S+/g)].map((match) => match.index);
  const columns = starts.map((start, index) => ({ start, end: starts[index + 1] ?? Infinity }));
  const apps = [];
  let truncated = 0;
  for (const line of lines.slice(separator + 1)) {
    if (!line.trim() || SEPARATOR.test(line)) break;
    if (/\b\d+\s+upgrades? available\b/i.test(line)) break;
    const values = columns.map(({ start, end }) => line.slice(start, end).trim());
    if (values.length < 4 || !values[0] || !values[1] || !values[2] || !values[3]) continue;
    if (ELLIPSIS.test(values[1])) {
      truncated += 1;
      continue;
    }
    if (!ID_PATTERN.test(values[1])) continue;
    apps.push({ name: values[0], id: values[1], version: values[2], available: values[3], source: values[4] || '' });
  }
  return { apps, raw, truncated };
}

module.exports = { parseWingetOutput, parseWingetUpgradeOutput: parseWingetOutput };

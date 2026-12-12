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

// Generic reader for the first table of `winget search` or `winget list`.
// Winget redraws its spinner with carriage returns, so only the text after the
// last \r on each line is what the console finally shows.
function parseWingetTable(output = '') {
  const lines = String(output).split('\n').map((line) => line.replace(/\r+$/, '').split('\r').pop());
  const separator = lines.findIndex((line) => SEPARATOR.test(line));
  if (separator < 1) return { columns: 0, rows: [], truncated: 0 };
  const header = lines[separator - 1];
  const starts = [...header.matchAll(/\S+/g)].map((match) => match.index);
  const columns = starts.map((start, index) => ({ start, end: starts[index + 1] ?? Infinity }));
  const rows = [];
  let truncated = 0;
  for (const line of lines.slice(separator + 1)) {
    if (!line.trim() || SEPARATOR.test(line)) break;
    // "<additional entries truncated due to result limit>" and similar notes.
    if (line.trim().startsWith('<')) break;
    const values = columns.map(({ start, end }) => line.slice(start, end).trim());
    if (!values[0] || !values[1]) continue;
    if (ELLIPSIS.test(values[1])) {
      truncated += 1;
      continue;
    }
    rows.push(values);
  }
  return { columns: columns.length, rows, truncated };
}

// Search columns: Name, Id, Version, [Match], Source.
function parseWingetSearchOutput(output) {
  const table = parseWingetTable(output);
  const packages = table.rows
    .filter((values) => ID_PATTERN.test(values[1]))
    .map((values) => ({
      name: values[0],
      id: values[1],
      version: values[2] || '',
      source: table.columns >= 4 ? values[table.columns - 1] || '' : '',
    }));
  return { packages, truncated: table.truncated };
}

// List columns: Name, Id, Version, [Available], [Source].
function parseWingetListOutput(output) {
  const table = parseWingetTable(output);
  const packages = table.rows.map((values) => ({
    name: values[0],
    id: values[1],
    version: values[2] || '',
    available: table.columns >= 5 ? values[3] || '' : '',
    source: table.columns >= 4 ? values[table.columns - 1] || '' : '',
  }));
  return { packages, truncated: table.truncated };
}

module.exports = {
  parseWingetOutput,
  parseWingetUpgradeOutput: parseWingetOutput,
  parseWingetTable,
  parseWingetSearchOutput,
  parseWingetListOutput,
};

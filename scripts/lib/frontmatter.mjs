// Front matter in a deliberately small subset of YAML, so that a typo fails loudly instead of being guessed at.
//
//   key: text            → string
//   key: "422"           → string (quotes keep leading zeros and colons)
//   key: 1932            → number
//   key: [35.5, 33.9]    → array of scalars
//   key:                 → array of strings, one per following line that starts with "  - "
//     - first
//   # a comment, on its own line or after a value (a "#" inside quotes is kept)
//
// Returns { data, body, bodyLine } where bodyLine is the 1-based line on which the body starts.

export function parseFrontmatter(source) {
  const lines = source.replace(/^﻿/, '').split(/\r?\n/);
  if (lines[0]?.trim() !== '---') throw new Error('line 1: the file must start with a "---" line');
  const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
  if (end < 0) throw new Error('the front matter is never closed with a second "---" line');

  const data = {};
  let listKey = null;
  for (let i = 1; i < end; i++) {
    const line = lines[i];
    const where = `line ${i + 1}`;
    if (!line.trim() || line.trim().startsWith('#')) continue;

    const item = line.match(/^\s+-\s+(.*)$/);
    if (item) {
      if (!listKey) throw new Error(`${where}: a list item with no "key:" line above it`);
      data[listKey].push(withoutComment(item[1].trim()));
      continue;
    }

    const pair = line.match(/^([a-z][a-z0-9_]*):(?:\s+(.*))?$/);
    if (!pair) throw new Error(`${where}: expected "key: value", got "${line.trim()}"`);
    const [, key, raw = ''] = pair;
    if (key in data) throw new Error(`${where}: "${key}" is set twice`);

    const value = withoutComment(raw.trim());
    if (value === '') {
      data[key] = [];
      listKey = key;
    } else {
      listKey = null;
      data[key] = value.startsWith('[') ? parseArray(value, where) : parseScalar(value);
    }
  }

  return { data, body: lines.slice(end + 1).join('\n'), bodyLine: end + 2 };
}

/** Drops a trailing "# comment". Quoted values keep everything between their quotes. */
function withoutComment(value) {
  const quote = value[0] === '"' || value[0] === "'" ? value[0] : null;
  if (quote) {
    const close = value.indexOf(quote, 1);
    return close > 0 && /^\s*(#.*)?$/.test(value.slice(close + 1)) ? value.slice(0, close + 1) : value;
  }
  if (value.startsWith('#')) return '';
  const comment = value.search(/\s#/);
  return comment < 0 ? value : value.slice(0, comment).trimEnd();
}

function parseArray(value, where) {
  if (!value.endsWith(']')) throw new Error(`${where}: the array is not closed with "]"`);
  const inner = value.slice(1, -1).trim();
  return inner === '' ? [] : inner.split(',').map(part => parseScalar(part.trim()));
}

function parseScalar(value) {
  const quoted = value.match(/^"(.*)"$/) ?? value.match(/^'(.*)'$/);
  if (quoted) return quoted[1];
  return /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value;
}

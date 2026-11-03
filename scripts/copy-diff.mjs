#!/usr/bin/env node
/**
 * 文案表改动对照
 * ------------------------------------------------------------------
 * 把「最初的导入版」和「现在这版」逐行比一遍，列出你改过的行。
 * 目的：确认你改的内容到底有没有接到页面上。
 */

import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const BASE = process.argv[2] || '727ee93';

function decode(buf) {
  const s = buf.toString('utf8');
  return (s.includes('\uFFFD') ? new TextDecoder('gbk').decode(buf) : s).replace(/^\uFEFF/, '');
}

function parse(src) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') {
      quoted = true;
      continue;
    }
    if (ch === ',') {
      row.push(cell);
      cell = '';
      continue;
    }
    if (ch === '\r') continue;
    if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function toMap(rows) {
  const map = new Map();
  for (const r of rows.slice(1)) {
    const id = (r[0] ?? '').trim();
    if (!id) continue;
    map.set(id, { zh: r[2] ?? '', state: (r[3] ?? '').trim(), area: (r[1] ?? '').trim() });
  }
  return map;
}

const before = toMap(parse(decode(execSync(`git show ${BASE}:src/data/copy.csv`, { maxBuffer: 1e8 }))));
const after = toMap(parse(decode(readFileSync('src/data/copy.csv'))));

const changed = [];
const added = [];
const removed = [];

for (const [id, v] of after) {
  if (!before.has(id)) {
    added.push(id);
    continue;
  }
  const o = before.get(id);
  if (o.zh !== v.zh || o.state !== v.state) changed.push({ id, from: o.zh, to: v.zh, state: v.state });
}

for (const id of before.keys()) if (!after.has(id)) removed.push(id);

console.log(`\n对照基线：${BASE}\n`);
console.log(`改过的行：${changed.length}`);
for (const c of changed) {
  console.log(`  [${c.state}] ${c.id}`);
  console.log(`    旧 «${c.from}»`);
  console.log(`    新 «${c.to}»`);
}
if (added.length) console.log(`\n新增：${added.join(', ')}`);
if (removed.length) console.log(`\n删除：${removed.join(', ')}`);
console.log('');

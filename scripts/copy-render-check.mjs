#!/usr/bin/env node
/**
 * 文案落地检查
 * ------------------------------------------------------------------
 * 回答：**表里改的内容，真的出现在页面上了吗？**
 *
 * 做法：把 copy.csv 里每条在用文案，拿去构建产物（dist）里找。
 *   · 在 HTML 里找到      → 服务端渲染，稳
 *   · 只在 JS 里找到      → 客户端注入，也对
 *   · 都找不到            → 这条没接到页面上（改了没效果）
 *
 * 带占位（{n} / {email} 之类）的会转成正则再找。
 */

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');
const CSV = join(ROOT, 'src/data/copy.csv');

if (!existsSync(DIST)) {
  console.error('[render] 先 npm run build');
  process.exit(1);
}

/* ---------- 读表 ---------- */
const raw = readFileSync(CSV);
const utf8 = raw.toString('utf8');
const text = (utf8.includes('\uFFFD') ? new TextDecoder('gbk').decode(raw) : utf8).replace(/^\uFEFF/, '');

function parseCsv(src) {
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

const rows = parseCsv(text);
const header = rows[0].map((h) => h.trim());
const at = Object.fromEntries(header.map((h, i) => [h, i]));

/* ---------- 收集产物文本 ---------- */
const html = [];
const js = [];

(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (extname(name) === '.html') html.push(readFileSync(full, 'utf8'));
    else if (extname(name) === '.js') js.push(readFileSync(full, 'utf8'));
  }
})(DIST);

const htmlText = html.join('\n');
const jsText = js.join('\n');

/** 占位符转正则 */
function toPattern(value) {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped.replace(/\\\{[a-zA-Z]+\\\}/g, '.+?'));
}

const results = { rendered: [], client: [], missing: [] };

for (const r of rows.slice(1)) {
  const id = (r[at.id] ?? '').trim();
  const zh = r[at.zh] ?? '';
  const state = (r[at.state] ?? '').trim();
  if (!id || !zh.trim() || state === '废弃') continue;

  const pattern = toPattern(zh.trim());

  if (pattern.test(htmlText)) results.rendered.push({ id, zh });
  else if (pattern.test(jsText)) results.client.push({ id, zh });
  else results.missing.push({ id, zh });
}

console.log(`\n[render] 在用的文案 ${results.rendered.length + results.client.length + results.missing.length} 条`);
console.log(`  ✓ 服务端渲染到页面：${results.rendered.length}`);
console.log(`  ✓ 客户端注入：      ${results.client.length}`);

if (results.missing.length) {
  console.log(`  ✗ 页面上找不到：    ${results.missing.length}`);
  for (const m of results.missing) {
    console.log(`     ${m.id}  "${m.zh.slice(0, 30)}"`);
  }
} else {
  console.log('  ✓ 没有找不到的');
}

console.log('');

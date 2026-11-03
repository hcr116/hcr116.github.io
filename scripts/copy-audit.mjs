#!/usr/bin/env node
/**
 * 文案表体检
 * ------------------------------------------------------------------
 * 回答一个问题：我改了表，为什么有些没生效？
 *
 * 检查项：
 *   1. 编码（UTF-8 / GBK）与 BOM
 *   2. 每一行的列数（有没有多/少逗号）
 *   3. 引号是否配对（没有引号还带逗号的格子会把后面挤歪）
 *   4. 空 id / 重复 id
 *   5. state 是否只用了 在用 / 待定 / 废弃
 *   6. 表里的 id 在代码里有没有人用（没人用的白写）
 *   7. 代码里用到的 id 表里有没有（缺了就走兜底字）
 *   8. 生成文件（copy.generated.ts）和表是否一致
 */

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = process.cwd();
const CSV = join(ROOT, 'src/data/copy.csv');
const GEN = join(ROOT, 'src/data/copy.generated.ts');

const raw = readFileSync(CSV);

/* ---------- 1. 编码 ---------- */
const utf8 = raw.toString('utf8');
const hasBom = utf8.charCodeAt(0) === 0xfeff;
const bad = (utf8.match(/\uFFFD/g) ?? []).length;
const text = (bad ? new TextDecoder('gbk').decode(raw) : utf8).replace(/^\uFEFF/, '');

console.log('\n=== 1. 编码 ===');
console.log(`字节 ${raw.length}｜${bad ? 'ANSI/GBK（脚本会兜底，但可能丢字）' : 'UTF-8'}｜BOM ${hasBom ? '有（已忽略）' : '无'}`);

/* ---------- 2/3. 逐行解析 ---------- */
/** 严格 CSV 解析：支持引号内的逗号与换行 */
function parseCsv(src) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  let line = 1;
  const starts = [];

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];

    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
        if (ch === '\n') line += 1;
      }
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
      rows.push({ cells: row, line: starts.shift() ?? line });
      row = [];
      cell = '';
      line += 1;
      continue;
    }
    cell += ch;
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push({ cells: row, line });
  }

  return { rows, unterminated: quoted };
}

/* 记录每行起始行号：粗略用行计数器即可 */
const lines = text.split(/\r?\n/);
const header = lines[0].split(',');
const parsed = parseCsv(text);

console.log('\n=== 2. 列数 ===');
console.log(`表头 ${header.length} 列：${header.join(' / ')}`);

const badCols = [];
const rows = parsed.rows.slice(1).filter((r) => r.cells.some((c) => c.trim() !== ''));

for (const r of rows) {
  if (r.cells.length !== header.length) badCols.push(r);
}

if (parsed.unterminated) console.log('✗ 有没闭合的引号（最后一格吞到文件尾）');
if (badCols.length) {
  console.log(`✗ ${badCols.length} 行列数不对：`);
  for (const r of badCols.slice(0, 10)) {
    console.log(`   ${r.cells.length} 列 → ${r.cells.slice(0, 2).join(' | ')}`);
  }
} else {
  console.log(`✓ 全部 ${rows.length} 行列数正常`);
}

/* ---------- 4. id ---------- */
const idx = Object.fromEntries(header.map((h, i) => [h.trim(), i]));
const idAt = idx.id ?? 0;
const zhAt = idx.zh ?? 2;
const stateAt = idx.state ?? 3;

const seen = new Map();
const emptyIds = [];
const dupIds = [];

for (const r of rows) {
  const id = (r.cells[idAt] ?? '').trim();
  if (!id) {
    emptyIds.push(r);
    continue;
  }
  if (seen.has(id)) dupIds.push(id);
  seen.set(id, r.cells[zhAt] ?? '');
}

console.log('\n=== 3. id ===');
console.log(`有效 id ${seen.size} 个`);
if (emptyIds.length) console.log(`✗ ${emptyIds.length} 行没有 id`);
if (dupIds.length) console.log(`✗ 重复 id：${[...new Set(dupIds)].join(', ')}`);
if (!emptyIds.length && !dupIds.length) console.log('✓ 没有空 id、没有重复');

/* ---------- 5. state ---------- */
const states = new Map();
for (const r of rows) {
  const s = (r.cells[stateAt] ?? '').trim();
  states.set(s, (states.get(s) ?? 0) + 1);
}
console.log('\n=== 4. state ===');
for (const [s, n] of states) console.log(`  "${s}" × ${n}`);
const odd = [...states.keys()].filter((s) => !['在用', '待定', '废弃'].includes(s));
if (odd.length) console.log(`✗ 有非标准 state：${odd.map((s) => `"${s}"`).join(', ')}（这些行会被当成"在用"或直接跳过）`);

/* ---------- 6/7. 代码里的引用 ---------- */
const SRC = join(ROOT, 'src');
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (['.astro', '.ts', '.mjs', '.js'].includes(extname(name))) {
      /* 生成文件里塞满了所有 id，扫它会把自己当引用 */
      if (name === 'copy.generated.ts' || name === 'copy.ts') return;
      files.push(full);
    }
  }
})(SRC);

const usedInCode = new Set();
for (const f of files) {
  const src = readFileSync(f, 'utf8');
  /* 直接调用的：t('x') / tf('x') / ct('x') */
  for (const m of src.matchAll(/\b(?:t|tf|ct)\(\s*'([^']+)'/g)) usedInCode.add(m[1]);
  /* 间接引用的：数组、映射表里出现的 id 字符串（brief 页就是 ['brief.intro.1', ...] 这种） */
  for (const m of src.matchAll(/['"`]([a-z][a-z0-9]*(?:\.[a-z0-9]+){1,3})['"`]/g)) {
    const v = m[1];
    if (/^(?:\.|node:)/.test(v)) continue;
    if (/\/(?:bin|lib)\//.test(v)) continue;
    if (/\.(md|ts|js|mjs|css|png|jpe?g|mp4|webm|svg|html|json|webp)$/i.test(v)) continue;
    if (/^v?\d/.test(v)) continue; /* 版本号、数字开头的不算文案 id */
    usedInCode.add(m[1]);
  }
}

const inTable = new Set(seen.keys());
const unused = [...inTable].filter((id) => !usedInCode.has(id));
const missing = [...usedInCode].filter((id) => !inTable.has(id));

console.log('\n=== 5. 表 ↔ 代码 ===');
console.log(`代码里调用 ${usedInCode.size} 个 id；表里 ${inTable.size} 个 id`);
if (missing.length) console.log(`✗ 代码在用、表里没有（会显示兜底字）：\n   ${missing.join(', ')}`);
if (unused.length) console.log(`· 表里有、代码没用到（白写或拼错）：\n   ${unused.slice(0, 40).join(', ')}${unused.length > 40 ? ` … 共 ${unused.length} 个` : ''}`);

/* ---------- 8. 生成文件是否一致 ---------- */
if (existsSync(GEN)) {
  const gen = readFileSync(GEN, 'utf8');
  const genMap = new Map();
  for (const m of gen.matchAll(/"([^"]+)":\s*("(?:[^"\\]|\\.)*")/g)) {
    genMap.set(m[1], JSON.parse(m[2]));
  }

  const diff = [];
  for (const [id, value] of seen) {
    if (!genMap.has(id)) {
      diff.push(`${id}：表里有，生成文件里没有`);
      continue;
    }
    if (genMap.get(id) !== value) {
      diff.push(`${id}：表="${value.slice(0, 24)}" | 生成="${String(genMap.get(id)).slice(0, 24)}"`);
    }
  }

  console.log('\n=== 6. 表 vs 生成文件 ===');
  console.log(`生成文件里有 ${genMap.size} 条`);
  if (diff.length) {
    console.log(`✗ ${diff.length} 条不一致（说明构建时没重新导入，或导入被跳过）：`);
    for (const d of diff.slice(0, 15)) console.log(`   ${d}`);
  } else {
    console.log('✓ 完全一致');
  }
} else {
  console.log('\n· 还没有 copy.generated.ts（先 npm run build）');
}

console.log('');

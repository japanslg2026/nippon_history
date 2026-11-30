#!/usr/bin/env node
// innerHTML / insertAdjacentHTML / Swal の html: に動的な値を埋め込んでいる箇所を洗い出す（監査用）。
// 使い方: npm i -D acorn acorn-walk && node tools/html-audit.mjs [--all]
//   既定は「外部入力に由来しうる名前（searchQuery, query, input, value, text など）」を含む箇所だけ表示。--all で全件。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as acorn from 'acorn';
import * as walk from 'acorn-walk';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const all = process.argv.includes('--all');
const files = [];
const scan = (d) => { for (const f of fs.readdirSync(path.join(root, d))) { const r = path.join(d, f); fs.statSync(path.join(root, r)).isDirectory() ? scan(r) : r.endsWith('.js') && files.push(r); } };
scan('js');
const RISKY = /search|query|input|\.value\b|userText|inputValue|fileName|filename|importedname/i;
const SAFE = /escapeHtml|escapeEventText|\besc\(|Math\.|\.length\b|toLocaleString|\.toFixed|formatYear|Number\(|parseInt/;
let total = 0, flagged = 0;
for (const f of files) {
  const src = fs.readFileSync(path.join(root, f), 'utf8').replace(/^﻿/, '');
  let ast; // index.html から切り出した js/index-main.js などは通常スクリプトなので、module → script の順で解析する
  for (const st of ['module', 'script']) { try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: st, locations: true }); break; } catch {} }
  if (!ast) { console.log(`${f}: 構文解析できず（監査対象外）`); continue; }
  const text = (n) => src.slice(n.start, n.end).replace(/\s+/g, ' ');
  const check = (kind, node, line) => {
    const exprs = [];
    walk.full(node, (n) => { if (n.type === 'TemplateLiteral') n.expressions.forEach(e => exprs.push(text(e))); });
    if (!exprs.length) return;
    total++;
    const bad = exprs.filter(e => RISKY.test(e) && !SAFE.test(e));
    if (all || bad.length) { flagged++; console.log(`${f}:${line} [${kind}] ${all ? exprs.length + '件' : bad.map(b => b.slice(0, 60)).join(' | ')}`); }
  };
  walk.full(ast, (n) => {
    if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression' && ['innerHTML', 'outerHTML'].includes(n.left.property.name)) check('innerHTML', n.right, n.loc.start.line);
    if (n.type === 'CallExpression' && n.callee.property?.name === 'insertAdjacentHTML') check('insertAdjacentHTML', n.arguments[1], n.loc.start.line);
    if (n.type === 'Property' && (n.key.name === 'html' || n.key.value === 'html') && n.value.type !== 'Literal') check('Swal.html', n.value, n.loc.start.line);
  });
}
console.log(`動的埋め込みあり ${total} 箇所 / 要確認 ${flagged} 箇所`);

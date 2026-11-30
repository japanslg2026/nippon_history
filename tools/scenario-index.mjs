#!/usr/bin/env node
// シナリオの正本は data/scenarios/<id>.json（1シナリオ1ファイル）。
// 一覧用の data/scenarios_meta.json（スタブ。起動時に先読みする軽量版）は、そこから自動生成する。
// 使い方: node tools/scenario-index.mjs          … scenarios_meta.json を再生成（新規IDは末尾に追加、削除されたIDは除去）
//         node tools/scenario-index.mjs --check  … 一覧が個別ファイルと一致するか確認（ズレがあれば終了コード1）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'data', 'scenarios');
const metaPath = path.join(root, 'data', 'scenarios_meta.json');
const check = process.argv.includes('--check');
const FIELDS = ['id', 'year', 'season', 'seasonIdx', 'title', 'subtitle', 'gengo', 'desc', 'lore_background', 'recommendedClan'];

const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
const byId = new Map();
let bad = 0;
for (const f of files) {
  const s = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8').replace(/^﻿/, ''));
  if (String(s.id) + '.json' !== f) { console.log(`ファイル名とidが不一致: ${f} (id=${s.id})`); bad++; }
  byId.set(String(s.id), s);
}
const old = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8').replace(/^﻿/, '')) : [];
const order = [...old.map(m => String(m.id)).filter(id => byId.has(id)), ...[...byId.keys()].filter(id => !old.some(m => String(m.id) === id))];
const meta = order.map(id => {
  const s = byId.get(id), m = {};
  for (const k of FIELDS) if (s[k] !== undefined) m[k] = s[k];
  m._isStub = true;
  return m;
});
const body = JSON.stringify(meta, null, 2);
const cur = fs.existsSync(metaPath) ? fs.readFileSync(metaPath, 'utf8').replace(/^﻿/, '') : '';
if (check) {
  if (cur !== body) { console.log('ズレ: data/scenarios_meta.json が個別ファイルと一致しません（node tools/scenario-index.mjs で再生成）'); bad++; }
  console.log(`確認: ${byId.size}本 / ズレ${bad}件`);
  process.exit(bad ? 1 : 0);
}
if (cur !== body) fs.writeFileSync(metaPath, body);
console.log(`一覧: ${meta.length}本 → data/scenarios_meta.json${cur !== body ? '（更新）' : '（変更なし）'}`);
process.exit(bad ? 1 : 0);

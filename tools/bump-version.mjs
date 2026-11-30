#!/usr/bin/env node
// キャッシュバスター(?v=)と DataLoader.DATA_VERSION を一括で同じ値にそろえる。
// 使い方:
//   node tools/bump-version.mjs            → 内容ハッシュ(h+10桁)で更新。中身が変わっていなければ何も変えない（冪等）
//   node tools/bump-version.mjs --stamp    → 従来どおり YYYYMMDD_HHmm で更新
//   node tools/bump-version.mjs 20261128_v72  → 指定値で更新
//   node tools/bump-version.mjs --check    → 混在確認＋「内容ハッシュと一致するか」の確認（CI用。ズレていれば終了コード1）
//   node tools/bump-version.mjs --dry      → 変更内容の件数だけ表示
// 対象: japan_slg.html / index.html / js/**/*.js / assets/kamons.js （http(s)の外部URLは対象外）
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const check = args.includes('--check'), dry = args.includes('--dry');
const given = args.find(a => !a.startsWith('--'));
const d = new Date(), p2 = n => String(n).padStart(2, '0');
const stamp = `${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}`;

const targets = ['japan_slg.html', 'index.html', 'assets/kamons.js'];
// 旧版の公開URL用に残っているデータ。現行のHTMLとDataLoaderはこれらを読み込まない。
const retiredInputs = new Set([
  'js/data.js', 'js/data_officers.js', 'js/data/map_borders.js',
  'data/scenario_1560.json', 'data/scenarios.json',
]);
const walk = (rel) => {
  const p = path.join(root, rel);
  for (const f of fs.readdirSync(p)) {
    const r = path.posix.join(rel, f);
    if (retiredInputs.has(r)) continue;
    if (fs.statSync(path.join(root, r)).isDirectory()) walk(r); else if (f.endsWith('.js')) targets.push(r);
  }
};
walk('js');

// 内容ハッシュ: ?v=… と DATA_VERSION を伏せ字にした上で、コード＋データ＋CSS を連結してハッシュする。
// （バージョン文字列そのものはハッシュに影響しないので、何度実行しても同じ値になる）
const hashDirs = ['data', 'css'];
const hashFiles = [...targets];
const walkAll = (rel, exts) => {
  const p = path.join(root, rel); if (!fs.existsSync(p)) return;
  for (const f of fs.readdirSync(p).sort()) {
    const r = path.posix.join(rel, f);
    if (retiredInputs.has(r)) continue;
    if (fs.statSync(path.join(root, r)).isDirectory()) walkAll(r, exts); else if (exts.some(e => f.endsWith(e))) hashFiles.push(r);
  }
};
for (const dd of hashDirs) walkAll(dd, ['.json', '.css']);
const contentHash = () => {
  const h = crypto.createHash('sha256');
  const paths = [...new Set(hashFiles.map(rel => rel.split(path.sep).join('/')))].sort();
  for (const rel of paths) {
    const p = path.join(root, rel); if (!fs.existsSync(p)) continue;
    let s = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    s = s.replace(/(\?v=)[0-9A-Za-z_]+/g, '$1_').replace(/(DATA_VERSION\s*(?:=|\|\|)\s*')[^']+(')/g, '$1_$2');
    h.update(rel + '\0' + s + '\0');
  }
  return 'h' + h.digest('hex').slice(0, 10);
};
const version = given || (args.includes('--stamp') ? stamp : contentHash());
if (!/^[0-9A-Za-z_]+$/.test(version)) { console.error('バージョンは英数字と_のみ'); process.exit(2); }

const found = new Map();
let changedFiles = 0, changedRefs = 0;
for (const rel of targets) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) continue;
  const raw = fs.readFileSync(p);                       // BOM・CRLFを保つためバッファのままutf8文字列化
  const src = raw.toString('utf8');
  let n = 0;
  let out = src.replace(/[^\s"'()`]+\?v=([0-9A-Za-z_]+)/g, (m, v) => {
    if (/^https?:/.test(m)) return m;
    found.set(v, (found.get(v) || 0) + 1);
    if (v === version) return m;
    n++; return m.replace(/\?v=[0-9A-Za-z_]+$/, `?v=${version}`);
  });
  out = out.replace(/(DATA_VERSION\s*=\s*')([^']+)(')/, (m, a, v, c) => {
    found.set(v, (found.get(v) || 0) + 1); if (v === version) return m; n++; return a + version + c;
  });
  out = out.replace(/(DATA_VERSION\s*\|\|\s*')([^']+)(')/g, (m, a, v, c) => (v === version ? m : (n++, a + version + c)));
  if (n) { changedFiles++; changedRefs += n; if (!check && !dry) fs.writeFileSync(p, out, 'utf8'); }
}
const list = [...found].map(([v, c]) => `${v}×${c}`).join(', ');
if (check) {
  console.log(`検出バージョン: ${list}`);
  const [only] = [...found.keys()];
  if (found.size > 1) { console.error('NG: バージョンが混在しています。node tools/bump-version.mjs で揃えてください'); process.exit(1); }
  if (!given && only !== version) { console.error(`NG: 内容が変わっていますがバージョン(${only})が古いままです。node tools/bump-version.mjs を実行してください（期待値 ${version}）`); process.exit(1); }
  console.log('OK'); process.exit(0);
}
console.log(`${dry ? '[dry] ' : ''}→ ${version}: ${changedFiles}ファイル / ${changedRefs}箇所を更新（旧: ${list}）`);

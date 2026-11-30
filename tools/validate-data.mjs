#!/usr/bin/env node
// データ整合性チェック（依存なし / Node 18+）
// 使い方: node tools/validate-data.mjs [プロジェクトルート] [--strict]
//   エラーがあれば終了コード1。--strict では警告もエラー扱い。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const strict = args.includes('--strict');
const root = path.resolve(args.find(a => !a.startsWith('--')) || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const errors = [], warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const load = (rel, optional = false) => {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) { if (!optional) err(`ファイルなし: ${rel}`); return null; }
  try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); }
  catch (e) { err(`JSON解析失敗: ${rel}: ${e.message}`); return null; }
};
const sample = (arr, n = 8) => arr.slice(0, n).join(', ') + (arr.length > n ? ` …他${arr.length - n}件` : '');

const provinces = load('data/provinces.json');
const officers = load('data/officers.json');
const clansFile = load('data/clans.json');
const governors = load('data/governors.json');
const rules = load('data/rules.json', true);
const meta = load('data/scenarios_meta.json');
// シナリオの正本は data/scenarios/<id>.json（scenarios_meta.json の順に読む）
const scenarios = meta ? meta.map(m => load(`data/scenarios/${m.id}.json`)).filter(Boolean) : null;
if (meta && fs.existsSync(path.join(root, 'data', 'scenarios'))) {
  const onDisk = fs.readdirSync(path.join(root, 'data', 'scenarios')).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5));
  const inMeta = new Set(meta.map(m => String(m.id)));
  const extra = onDisk.filter(i => !inMeta.has(i));
  if (extra.length) err(`scenarios_meta.json に無い個別ファイル: ${extra.join(', ')}（node tools/scenario-index.mjs で再生成）`);
}

const provIds = new Set((provinces || []).map(p => p.id));
const clanIds = new Set(Object.keys(clansFile?.clans || {}));
// コード上で特別扱いされている疑似所属（GameState.js 参照）
const SENTINEL_CLANS = new Set(['ronin', 'independent', 'court']);
const clanOk = (c) => !c || clanIds.has(c) || SENTINEL_CLANS.has(c);
const officerIds = new Set((officers || []).map(o => o.id));

// 1. 領国
if (provinces) {
  if (provIds.size !== provinces.length) err('provinces: ID重複あり');
  const byId = new Map(provinces.map(p => [p.id, p]));
  const bad = [], asym = [];
  for (const p of provinces) {
    if (!(p.neighbors || []).length) warn(`provinces: 隣接なし ${p.id}`);
    for (const n of p.neighbors || []) {
      if (!byId.has(n)) bad.push(`${p.id}→${n}`);
      else if (!(byId.get(n).neighbors || []).includes(p.id)) asym.push(`${p.id}→${n}`);
    }
  }
  if (bad.length) err(`provinces: 存在しない隣接参照 ${bad.length}件: ${sample(bad)}`);
  if (asym.length) err(`provinces: 隣接が片方向 ${asym.length}件: ${sample(asym)}`);
}

// 2. 武将
if (officers) {
  const seen = new Set(), dup = [], badClan = [], badProv = [], badStat = [];
  for (const o of officers) {
    if (seen.has(o.id)) dup.push(o.id); seen.add(o.id);
    if (!clanOk(o.clanId)) badClan.push(`${o.id}(${o.name}):${o.clanId}`);
    if (o.defaultProv && !provIds.has(o.defaultProv)) badProv.push(`${o.id}:${o.defaultProv}`);
    for (const k of ['military', 'politic', 'intel']) {
      const v = o[k];
      if (typeof v !== 'number' || v < 0 || v > 100) badStat.push(`${o.id}.${k}=${v}`);
    }
  }
  if (dup.length) err(`officers: ID重複 ${dup.length}件: ${sample(dup)}`);
  if (badClan.length) err(`officers: 存在しない家(clanId) ${badClan.length}件: ${sample(badClan)}`);
  if (badProv.length) err(`officers: 存在しないdefaultProv ${badProv.length}件: ${sample(badProv)}`);
  if (badStat.length) err(`officers: 能力値が0〜100外/欠落 ${badStat.length}件: ${sample(badStat)}`);
  // 同名: 生年が近い(±10年)同名は重複の疑い
  const byName = new Map();
  for (const o of officers) { if (!byName.has(o.name)) byName.set(o.name, []); byName.get(o.name).push(o); }
  let reviewed = new Set();
  try { const rv = JSON.parse(fs.readFileSync(path.join(root, 'data', 'duplicate-names-reviewed.json'), 'utf8')); for (const r of rv.reviewed || []) if (r.verdict === 'distinct') reviewed.add([...r.ids].sort().join('|')); } catch (e) { /* 任意ファイル */ }
  const suspicious = [];
  for (const [n, list] of byName) {
    if (list.length < 2) continue;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (Math.abs((a.birthYear ?? 9999) - (b.birthYear ?? -9999)) <= 10 && !reviewed.has([a.id, b.id].sort().join('|'))) suspicious.push(`${n}(${a.id}/${b.id})`);
    }
  }
  if (suspicious.length) warn(`officers: 同名かつ生年±10年 ${suspicious.length}組（重複の疑い）: ${sample(suspicious)}`);
  const noLore = officers.filter(o => !o.lore).length;
  if (noLore) warn(`officers: 列伝(lore)が空 ${noLore}人`);
  const lite = load('data/officers_lite.json', true);
  if (lite && lite.length !== officers.length) err(`officers_lite.json の件数(${lite.length})が officers.json(${officers.length}) と不一致（python tools/build_derived_data.py で再生成）`);
  const loreMap = load('data/officers_lore.json', true);
  if (loreMap && typeof loreMap === 'object') {
    const missingLoreIds = officers.filter(o => o.lore && !loreMap[o.id]).length;
    if (missingLoreIds) err(`officers_lore.json に未反映の武将 ${missingLoreIds}件（python tools/build_derived_data.py で再生成）`);
  }
}

// 3. 知事(城代)  構造: { governors:{シナリオ:{領国:武将}}, pinnedGovernors:{...}, jodaiClans:{シナリオ:{武将:家}}, <その他シナリオ名>:{領国:武将} }
//    値が空文字/null は「意図的な未任命」として許容する。
if (governors) {
  const badO = [], badP = [], badC = [];
  const checkMap = (label, map) => {
    for (const [pid, oid] of Object.entries(map || {})) {
      if (!provIds.has(pid)) badP.push(`${label}/${pid}`);
      if (oid && typeof oid === 'string' && !officerIds.has(oid)) badO.push(`${label}/${pid}→${oid}`);
    }
  };
  for (const [k, v] of Object.entries(governors)) {
    if (k === 'governors' || k === 'pinnedGovernors') { for (const [sid, m] of Object.entries(v)) checkMap(`${k}:${sid}`, m); }
    else if (k === 'jodaiClans') {
      for (const [sid, m] of Object.entries(v)) for (const [oid, cid] of Object.entries(m)) {
        if (!officerIds.has(oid)) badO.push(`jodaiClans:${sid}/${oid}`);
        if (!clanIds.has(cid)) badC.push(`jodaiClans:${sid}/${oid}→${cid}`);
      }
    } else checkMap(k, v);
  }
  if (badO.length) err(`governors: 存在しない武将ID ${badO.length}件: ${sample(badO)}`);
  if (badP.length) err(`governors: 存在しない領国 ${badP.length}件: ${sample(badP)}`);
  if (badC.length) err(`governors: 存在しない家 ${badC.length}件: ${sample(badC)}`);
}

// 4. シナリオ
if (scenarios && meta) {
  const sIds = new Set(scenarios.map(s => String(s.id)));
  const missing = meta.filter(m => !sIds.has(String(m.id))).map(m => m.id);
  if (missing.length) err(`個別ファイルが無い/不正なシナリオ: ${sample(missing)}`);
  if (sIds.size !== scenarios.length) warn('シナリオID重複（同年別シナリオはid要確認）');
  for (const s of scenarios) {
    const owners = s.owners || {};
    const badOwn = Object.entries(owners).filter(([, c]) => c && c !== 'none' && !clanOk(c)).map(([p, c]) => `${p}:${c}`);
    const badKey = Object.keys(owners).filter(p => !provIds.has(p));
    if (badOwn.length) err(`scenario ${s.id}: 存在しない家 ${badOwn.length}件: ${sample(badOwn)}`);
    if (badKey.length) err(`scenario ${s.id}: 存在しない領国 ${badKey.length}件: ${sample(badKey)}`);
    if (s.recommendedClan && typeof s.recommendedClan === 'string' && !clanIds.has(s.recommendedClan)) {
      warn(`scenario ${s.id}: recommendedClan「${s.recommendedClan}」が未定義`);
    }
  }
}

// 5. rules.json
if (rules) {
  const aliasBad = Object.entries(rules.officerIdAliases || {}).filter(([, to]) => !officerIds.has(to)).map(([f, t]) => `${f}→${t}`);
  if (aliasBad.length) warn(`rules.officerIdAliases: 統合先が存在しない ${aliasBad.length}件: ${sample(aliasBad)}`);
  const nab = (rules.nonAbsorbableClans || []).filter(c => !clanOk(c));
  if (nab.length) warn(`rules.nonAbsorbableClans: 未定義の家 ${sample(nab)}`);
}

// 6. バージョン文字列の一貫性
const verFiles = ['japan_slg.html', 'index.html', 'js', 'assets/kamons.js'];
const versions = new Map();
const scan = (rel) => {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) return;
  if (fs.statSync(p).isDirectory()) { for (const f of fs.readdirSync(p)) scan(path.join(rel, f)); return; }
  if (!/\.(html|js)$/.test(p) || fs.statSync(p).size > 2e6) return;
  const t = fs.readFileSync(p, 'utf8');
  for (const m of t.matchAll(/[^\s"'()`]+\?v=([0-9A-Za-z_]+)/g)) {
    if (/^https?:/.test(m[0])) continue;
    versions.set(m[1], (versions.get(m[1]) || 0) + 1);
  }
  const d = t.match(/DATA_VERSION\s*=\s*'([^']+)'/); if (d) versions.set(d[1], (versions.get(d[1]) || 0) + 1);
};
verFiles.forEach(scan);
if (versions.size > 1) warn(`?v= のバージョンが ${versions.size} 種混在: ${[...versions].map(([v, n]) => `${v}×${n}`).join(', ')}（node tools/bump-version.mjs で統一）`);

console.log(`検証対象: ${root}`);
for (const w of warns) console.log(`  [警告] ${w}`);
for (const e of errors) console.log(`  [エラー] ${e}`);
console.log(`結果: エラー${errors.length}件 / 警告${warns.length}件`);
process.exit(errors.length || (strict && warns.length) ? 1 : 0);

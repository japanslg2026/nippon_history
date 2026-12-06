#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
公開前ワンストップ準備スクリプト（Python標準ライブラリのみで動作）

  python tools/release_prep.py

実行内容:
  1. データ整合性チェック（シナリオ一覧・領国・武将・城代・参照切れ）
  2. 派生軽量JSON生成（python tools/build_derived_data.py）
  3. 静的SEOページ・分割サイトマップ生成（python tools/build_static.py）
  4. キャッシュバスター（?v= / DATA_VERSION）を bump-version.mjs と同一SHA-256規則で統一
  5. 最終検証（バージョン一致・ES Module相対import・サイトマップXML・リンク切れ0件）
"""
import glob
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.parse
import xml.etree.ElementTree as ET

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
os.chdir(ROOT)

BASE = 'https://japanslg2026.github.io/nippon_history/'
SM_NS = 'http://www.sitemaps.org/schemas/sitemap/0.9'
IMG_NS = 'http://www.google.com/schemas/sitemap-image/1.1'


def run_step(title, cmd):
    print(f'\n=== {title} ===')
    r = subprocess.run(cmd, cwd=ROOT)
    if r.returncode != 0:
        raise SystemExit(f'失敗: {title} (exit={r.returncode})')


def check_data_integrity():
    print('\n=== 1. データ整合性チェック ===')
    def load_j(rel):
        with open(os.path.join(ROOT, rel), encoding='utf-8-sig') as f:
            return json.load(f)

    provs = load_j('data/provinces.json')
    offs = load_j('data/officers.json')
    clans_f = load_j('data/clans.json')
    govs = load_j('data/governors.json')
    rules = load_j('data/rules.json')
    meta = load_j('data/scenarios_meta.json')

    prov_ids = {p['id'] for p in provs}
    clan_ids = set((clans_f.get('clans') or {}).keys())
    off_ids = {o['id'] for o in offs}
    sentinel = {'ronin', 'independent', 'court'}
    clan_ok = lambda c: (not c) or (c in clan_ids) or (c in sentinel)

    errors = []
    # シナリオファイルと scenarios_meta.json の一致
    disk_ids = {os.path.splitext(os.path.basename(p))[0] for p in glob.glob('data/scenarios/*.json')}
    meta_ids = {str(m['id']) for m in meta}
    if disk_ids != meta_ids:
        errors.append(f'scenarios_meta.json と data/scenarios/*.json が不一致: extra={disk_ids - meta_ids}, missing={meta_ids - disk_ids}')

    # 領国隣接対称性
    by_id = {p['id']: p for p in provs}
    for p in provs:
        for nb in p.get('neighbors') or []:
            if nb not in by_id:
                errors.append(f'存在しない隣接領国: {p["id"]}->{nb}')
            elif p['id'] not in (by_id[nb].get('neighbors') or []):
                errors.append(f'片方向隣接: {p["id"]}->{nb}')

    # 武将
    seen_o = set()
    for o in offs:
        oid = o.get('id')
        if oid in seen_o:
            errors.append(f'武将ID重複: {oid}')
        seen_o.add(oid)
        if not clan_ok(o.get('clanId')):
            errors.append(f'武将 {oid}: 未定義家 {o.get("clanId")}')
        if o.get('defaultProv') and o['defaultProv'] not in prov_ids:
            errors.append(f'武将 {oid}: 未定義領国 {o["defaultProv"]}')

    # シナリオ所有者
    for m in meta:
        sc = load_j(f'data/scenarios/{m["id"]}.json')
        for pid, cid in (sc.get('owners') or {}).items():
            if pid not in prov_ids:
                errors.append(f'シナリオ {m["id"]}: 未定義領国 {pid}')
            if cid and cid != 'none' and not clan_ok(cid):
                errors.append(f'シナリオ {m["id"]}: 未定義家 {cid}')

    # 知事
    for k, v in govs.items():
        if k in ('governors', 'pinnedGovernors'):
            for sid, mp in v.items():
                for pid, oid in (mp or {}).items():
                    if pid not in prov_ids:
                        errors.append(f'{k}:{sid}: 未定義領国 {pid}')
                    if oid and isinstance(oid, str) and oid not in off_ids:
                        errors.append(f'{k}:{sid}: 未定義武将 {oid}')
        elif k == 'jodaiClans':
            for sid, mp in v.items():
                for oid, cid in (mp or {}).items():
                    if oid not in off_ids:
                        errors.append(f'jodaiClans:{sid}: 未定義武将 {oid}')
                    if cid not in clan_ids:
                        errors.append(f'jodaiClans:{sid}: 未定義家 {cid}')

    # rules aliases
    for k, v in (rules.get('officerIdAliases') or {}).items():
        if v not in off_ids:
            errors.append(f'rules.officerIdAliases: 未定義先 {k}->{v}')

    if errors:
        for e in errors[:20]:
            print('  [エラー]', e)
        raise SystemExit(f'データ整合性エラー: {len(errors)}件')
    print(f'OK: 領国 {len(provs)} / 武将 {len(offs)} / 家 {len(clan_ids)} / シナリオ {len(meta)}（エラー0件）')


def bump_version():
    print('\n=== 4. キャッシュバスター (?v= / DATA_VERSION) 統一 ===')
    retired_inputs = {
        'js/data.js', 'js/data_officers.js', 'js/data/map_borders.js',
        'data/scenario_1560.json', 'data/scenarios.json',
    }
    targets = ['japan_slg.html', 'index.html', 'assets/kamons.js']
    for r, _, files in os.walk('js'):
        for f in files:
            rel = os.path.join(r, f).replace('\\', '/')
            if rel in retired_inputs:
                continue
            if f.endswith('.js'):
                targets.append(rel)

    hash_files = {t for t in targets if os.path.exists(t)}
    for d, exts in [('data', ['.json']), ('css', ['.css'])]:
        for r, _, files in os.walk(d):
            for f in files:
                rel = os.path.join(r, f).replace('\\', '/')
                if rel in retired_inputs:
                    continue
                if any(f.endswith(e) for e in exts):
                    hash_files.add(rel)

    h = hashlib.sha256()
    for rel in sorted(hash_files):
        s = open(rel, 'r', encoding='utf-8').read()
        s = re.sub(r'(\?v=)[0-9A-Za-z_]+', r'\1_', s)
        s = re.sub(r"(DATA_VERSION\s*(?:=|\|\|)\s*')[^']+(')", r'\1_\2', s)
        h.update((rel + '\0' + s + '\0').encode('utf-8'))
    version = 'h' + h.digest().hex()[:10]

    changed_files = 0
    changed_refs = 0
    for rel in targets:
        if not os.path.exists(rel):
            continue
        src = open(rel, 'r', encoding='utf-8').read()
        cnt = [0]

        def repl_v(m):
            full, v = m.group(0), m.group(1)
            if re.match(r'^https?:', full) or v == version:
                return full
            cnt[0] += 1
            return re.sub(r'\?v=[0-9A-Za-z_]+$', f'?v={version}', full)

        out = re.sub(r'[^\s"\'()`]+\?v=([0-9A-Za-z_]+)', repl_v, src)

        def repl_dv(m):
            if m.group(2) == version:
                return m.group(0)
            cnt[0] += 1
            return m.group(1) + version + m.group(3)

        out = re.sub(r"(DATA_VERSION\s*=\s*')([^']+)(')", repl_dv, out, count=1)
        out = re.sub(r"(DATA_VERSION\s*\|\|\s*')([^']+)(')", repl_dv, out)
        if cnt[0]:
            changed_files += 1
            changed_refs += cnt[0]
            with open(rel, 'w', encoding='utf-8', newline='\n') as f:
                f.write(out)

    print(f'→ {version}: {changed_files}ファイル / {changed_refs}箇所を更新')
    return version


def verify_final(expected_ver):
    print('\n=== 5. 最終検証 ===')
    # バージョン一致
    targets = ['japan_slg.html', 'index.html', 'assets/kamons.js'] + [
        p.replace('\\', '/') for p in glob.glob('js/**/*.js', recursive=True)
    ]
    vers = {}
    for rel in targets:
        if not os.path.exists(rel):
            continue
        t = open(rel, 'r', encoding='utf-8').read()
        for m in re.finditer(r'[^\s"\'()`]+\?v=([0-9A-Za-z_]+)', t):
            if m.group(0).startswith('http'):
                continue
            vers[m.group(1)] = vers.get(m.group(1), 0) + 1
        d = re.search(r"DATA_VERSION\s*=\s*'([^']+)'", t)
        if d:
            vers[d.group(1)] = vers.get(d.group(1), 0) + 1
    assert list(vers.keys()) == [expected_ver], f'バージョン不一致: {vers} vs {expected_ver}'

    # officers.json と officers_lite.json 一致
    offs = json.load(open('data/officers.json', encoding='utf-8-sig'))
    lite = json.load(open('data/officers_lite.json', encoding='utf-8-sig'))
    lore = json.load(open('data/officers_lore.json', encoding='utf-8-sig'))
    assert len(offs) == len(lite) == len(lore), 'officers 派生JSONの件数不一致'

    # ES Module インポート
    for jf in glob.glob('js/**/*.js', recursive=True):
        txt = open(jf, encoding='utf-8').read()
        base = os.path.dirname(jf)
        for m in re.finditer(r'''(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"](\.[^'"]+)['"]''', txt):
            resolved = os.path.normpath(os.path.join(base, m.group(1).split('?')[0]))
            assert os.path.exists(resolved), f'ES Module 解決失敗: {jf} -> {m.group(1)}'

    # sitemapindex / urlset 実在確認
    idx_root = ET.parse('sitemap.xml').getroot()
    sub_locs = [el.text for el in idx_root.findall(f'{{{SM_NS}}}sitemap/{{{SM_NS}}}loc')]
    total_urls = 0
    if sub_locs:
        for sl in sub_locs:
            assert sl.startswith(BASE), f'不正なサブサイトマップURL: {sl}'
            sub_rel = urllib.parse.unquote(sl[len(BASE):])
            assert os.path.exists(sub_rel), f'サブサイトマップなし: {sub_rel}'
            sub_root = ET.parse(sub_rel).getroot()
            for u_el in sub_root.findall(f'{{{SM_NS}}}url/{{{SM_NS}}}loc'):
                total_urls += 1
                rel = urllib.parse.unquote((u_el.text or '')[len(BASE):] or 'index.html')
                assert os.path.exists(rel), f'サイトマップ対象ファイルなし: {rel}'
            for i_el in sub_root.findall(f'{{{SM_NS}}}url/{{{IMG_NS}}}image/{{{IMG_NS}}}loc'):
                rel = urllib.parse.unquote((i_el.text or '')[len(BASE):])
                assert os.path.exists(rel), f'サイトマップ画像なし: {rel}'
    else:
        for u_el in idx_root.findall(f'{{{SM_NS}}}url/{{{SM_NS}}}loc'):
            total_urls += 1
            rel = urllib.parse.unquote((u_el.text or '')[len(BASE):] or 'index.html')
            assert os.path.exists(rel), f'サイトマップ対象ファイルなし: {rel}'

    print(f'OK: バージョン {expected_ver} ({vers[expected_ver]}箇所一致) / 武将 {len(offs)}名同期 / ES Module正常 / サイトマップ {len(sub_locs)}分割・{total_urls} URL検証完了')


def main():
    check_data_integrity()
    run_step('2. 派生軽量データ生成 (build_derived_data.py)', [sys.executable, 'tools/build_derived_data.py'])
    run_step('3. 静的SEOページ・分割サイトマップ生成 (build_static.py)', [sys.executable, 'tools/build_static.py'])
    ver = bump_version()
    verify_final(ver)
    print('\nすべて完了しました。')


if __name__ == '__main__':
    main()

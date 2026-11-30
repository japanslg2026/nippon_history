#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
派生軽量データ生成スクリプト

  python tools/build_derived_data.py

入力: data/officers.json
出力:
  - data/officers_lite.json : 初期起動用の軽量版（lore/desc/bio/note/notes を除き、長文列伝フラグ _longLore を付与）
  - data/officers_lore.json : 列伝・解説の遅延読込用マップ（{ id: { lore, desc?, bio? } }）
"""
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = os.path.join(ROOT, 'data', 'officers.json')
OUT_LITE = os.path.join(ROOT, 'data', 'officers_lite.json')
OUT_LORE = os.path.join(ROOT, 'data', 'officers_lore.json')

DROP_KEYS = {'lore', 'desc', 'bio', 'note', 'notes'}


def main():
    with open(SRC, 'r', encoding='utf-8-sig') as f:
        officers = json.load(f)

    lite = []
    lore_map = {}

    for o in officers:
        if not isinstance(o, dict) or not o.get('id'):
            continue
        item = {k: v for k, v in o.items() if k not in DROP_KEYS}
        lore_text = o.get('lore') or ''
        if len(lore_text) > 80:
            item['_longLore'] = True
        lite.append(item)

        entry = {}
        if lore_text:
            entry['lore'] = lore_text
        if o.get('desc'):
            entry['desc'] = o['desc']
        if o.get('bio'):
            entry['bio'] = o['bio']
        if entry:
            lore_map[o['id']] = entry

    with open(OUT_LITE, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(lite, f, ensure_ascii=False, separators=(',', ':'))

    with open(OUT_LORE, 'w', encoding='utf-8', newline='\n') as f:
        json.dump(lore_map, f, ensure_ascii=False, separators=(',', ':'))

    src_mb = os.path.getsize(SRC) / 1024 / 1024
    lite_mb = os.path.getsize(OUT_LITE) / 1024 / 1024
    lore_mb = os.path.getsize(OUT_LORE) / 1024 / 1024
    print(f'officers.json: {src_mb:.2f} MB -> officers_lite.json: {lite_mb:.2f} MB + officers_lore.json: {lore_mb:.2f} MB ({len(lite)}名)')


if __name__ == '__main__':
    main()

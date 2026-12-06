# 戦国天下統一伝 & 日本史 勢力図・人物一覧 ～日本通史総覧～

ブラウザでそのまま動作する本格的な日本通史データベース＆歴史戦略シミュレーションゲームです。

## 公開ページ

- **日本史 勢力図・人物一覧 ～日本通史総覧～**: https://japanslg2026.github.io/nippon_history/
- **戦国天下統一伝 〜群雄割拠の覇道〜（ブラウザゲーム）**: https://japanslg2026.github.io/nippon_history/japan_slg.html
- **全ページ索引**: https://japanslg2026.github.io/nippon_history/archive/index.html

## 主な構成

- `index.html` / `js/index-main.js` — 全74時代（神武東征〜西南戦争）＋仮想シナリオの勢力図・城郭・人物列伝ビューア
- `japan_slg.html` / `js/app.js` — 内政・外交・野戦・攻城戦・歴史イベント・観戦モード搭載の無料歴史SLG
- `data/` — シナリオ（75本）・全国205領国・317大名家・9,410名の人物マスターデータ
- `tools/` — データ整合性検証、キャッシュバスター管理、静的SEOページ生成、スモークテスト・AI自己対戦スクリプト

## 開発・検証コマンド

```bash
# 初回のみ開発依存パッケージを導入
npm install

# データ整合性・シナリオ索引・キャッシュバスター・XSS監査
npm run check:scenarios
npm run validate:strict
npm run check:version
npm run audit:html

# 派生軽量JSON（officers_lite.json / officers_lore.json）および静的SEOページ再生成
npm run build:derived
npm run build:static

# 上記をまとめて検証・再生成・キャッシュバスター統一（Pythonのみで動作）
npm run release:prep

# 実ブラウザスモークテスト / AI自己対戦テスト
npm run smoke
npm run selfplay
```

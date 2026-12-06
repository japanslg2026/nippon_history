# tools/

| スクリプト | 用途 | コマンド |
|---|---|---|
| validate-data.mjs | データ整合性チェック（隣接・家/武将/領国参照・能力値・同名重複・?v=混在・シナリオ一覧のズレ） | `node tools/validate-data.mjs` |
| bump-version.mjs | `?v=` と `DATA_VERSION` を一括で同じ値に更新 | `node tools/bump-version.mjs <新バージョン>` |
| scenario-index.mjs | `data/scenarios_meta.json`（シナリオ一覧）を個別ファイルから再生成／`--check` で一致確認 | `node tools/scenario-index.mjs` |
| selfplay.mjs | jsdom で AI 同士を自動対戦させ、クラッシュ・停滞を検出（`npm i -D jsdom` が必要） | `node tools/selfplay.mjs --scenario 1560 --years 20 --runs 3 --seed 1` |
| html-audit.mjs | HTML内のインラインJSをASTで解析し、innerHTML への未エスケープ展開を検出（`npm i -D acorn acorn-walk` が必要） | `node tools/html-audit.mjs index.html` |
| build_static.py | 検索エンジン向けの静的ページ（scenario/・archive/・sitemap.xml）を生成。`data/scenarios/` を読む | `python tools/build_static.py` |
| release_prep.py | 公開前の整合性チェック・派生JSON生成・静的SEO生成・`?v=`/`DATA_VERSION`統一・最終検証を一括実行（`--check` で更新せず検証のみ） | `python tools/release_prep.py` / `python tools/release_prep.py --check` |
| setup_hooks.py | `.git/hooks/pre-commit` を冪等にインストールし、コミット前に関連変更があれば `release_prep.py --check` を自動実行 | `python tools/setup_hooks.py` |
| scenario_editor.html | シナリオ・領国・大名・武将の統合編集エディタ。`data/scenarios/<id>.json` を読み書き | ブラウザで開き、保存時に `data/` フォルダを選択 |
| excel_editor.html | 大名・武将・シナリオの Excel ⇔ JSON 同期ツール。同上 | 同上 |
| event_editor.html | 歴史イベント（`events.json`）のエディタ | 同上 |

## データの正本
- シナリオ: **`data/scenarios/<id>.json`（1シナリオ1ファイル）が正本**。`data/scenarios.json` と `data/scenario_1560.json` は廃止。
- `data/scenarios_meta.json` は個別ファイルから自動生成する一覧（直接編集しない。両エディタは保存時に自動で更新する）。シナリオを追加・削除・題名変更したら `node tools/scenario-index.mjs` を実行する。
- 同名武将の判定結果は `data/duplicate-names-reviewed.json`（distinct=別人 / duplicate=同一人物の疑い）。

公開前の手順: `node tools/scenario-index.mjs` → `node tools/validate-data.mjs`（エラー0）→ `node tools/bump-version.mjs <版>` → commit。
`--strict` を付けると警告もエラー扱い（CI向け）。

## 追加ツール・仕組み（2026-11-28）

### 実ブラウザのスモークテスト `tools/smoke-test.mjs`
`npm i -D playwright-core sweetalert2@11 lucide@1.66.0` のあと `node tools/smoke-test.mjs [--seasons=10] [--chrome=<パス>]`。
手元の Chrome/Edge で japan_slg.html と index.html を実際に開き、起動 → シナリオ切替 → 季節進行 → 保存/読込 → JSONインポート → 旧セーブ移行 → 名鑑 → コンソールエラー無し、を確認する。外部CDNは node_modules の同等品で代替（オフライン可）。
※ 開発用コピーで assets/fonts・assets/images が無いと 404 がエラー扱いになる。

### キャッシュバスター `tools/bump-version.mjs`
引数なしで **内容ハッシュ（h＋10桁）** に更新（コード・data・css が変わらなければ値も変わらない＝冪等）。`--stamp` で日時形式、`<値>` で手動指定。
`--check` は「版の混在」と「内容に対して版が古い」を検出して終了コード1を返す（CI/コミット前確認用）。データやJSを直したら `node tools/bump-version.mjs` を1回実行する。

### セーブの版管理 `js/core/SaveMigration.js`
セーブは `version`（現在 5）と `dataVersion` を持つ。読込時に (1) 形式の段階移行、(2) rules.json `officerIdAliases` による統合武将IDの読み替え・重複整理・存在しない武将/家IDの修復を行い、修復があればログに1行出す。形式を変えるときは `CURRENT_SAVE_VERSION` を上げ `MIGRATIONS` に変換関数を足す。

### index.html の外部化
巨大な inline `<script>`/`<style>` は `js/index-main.js`、`css/main.css` 等へ移した（読込順は元の位置のまま）。css 内の相対 url は `../assets/...`。html-audit.mjs は js/ 配下（index-main.js 含む）を対象にする。

## 公開前準備・Gitフック・CIチェック

### ワンストップ公開前準備 `tools/release_prep.py`
- 通常実行 (`python tools/release_prep.py`):
  1. データ整合性チェック（`scenarios_meta.json`・隣接対称性・武将/領国/城代参照・`officerIdAliases`）
  2. 派生軽量JSON再生成（`tools/build_derived_data.py` → `data/officers_lite.json`, `data/officers_lore.json`）
  3. 静的SEOページ・分割サイトマップ再生成（`tools/build_static.py`）
  4. `?v=` / `DATA_VERSION` の SHA-256 ハッシュ統一（`bump-version.mjs` と同一規則）
  5. 最終検証（バージョン一致・派生JSON件数一致・ES Module相対import・サイトマップXMLの実在確認）
- 検証のみ (`python tools/release_prep.py --check`):
  ファイルを一切変更せず、データ整合性・派生JSON (`officers_lite.json` / `officers_lore.json`) の最新性・`?v=` / `DATA_VERSION` の SHA-256 一致・ES Module import・サイトマップを検証する。不整合があれば終了コード1で停止する。

### pre-commit フック導入 `tools/setup_hooks.py`
`python tools/setup_hooks.py` を実行すると `.git/hooks/pre-commit`（Git for Windows / Linux / macOS 対応の POSIX `#!/bin/sh`）を冪等にインストールする。
`data/`, `js/`, `css/`, `index.html`, `japan_slg.html`, `archive/index.html`, `tools/build_*.py`, `tools/release_prep.py` のいずれかがステージされている場合、コミット前に自動で `release_prep.py --check` を実行する。チェックに失敗した場合は案内に従って `python tools/release_prep.py` を実行し、更新ファイルを `git add` してから再コミットする。

### GitHub Actions CI (`.github/workflows/ci.yml`)
`push`（`main` / `master`）および `pull_request` で以下を実行する:
- `node tools/scenario-index.mjs --check`
- `node tools/validate-data.mjs --strict`
- `node tools/bump-version.mjs --check`（不一致時は `release_prep.py` / `bump-version.mjs` 実行を案内するエラーを出力）
- `npm install --no-audit --no-fund acorn acorn-walk jsdom`
- `node tools/html-audit.mjs`
- `npm run test:deployment`
- `node --test tests/*.test.mjs`
- `PYTHONPATH=tools python3 -m unittest tools/test_sitemap_dates.py`
- `python3 tools/build_static.py`

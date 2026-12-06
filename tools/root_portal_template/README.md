# `japanslg2026.github.io` ルート公開ポータル セットアップ手順

現在、`https://japanslg2026.github.io/nippon_history/`（本体リポジトリ）は `200 OK` で公開されていますが、ルートドメイン `https://japanslg2026.github.io/` に対応するリポジトリ **`japanslg2026/japanslg2026.github.io`** は未作成のため `HTTP 404` となっています。

このディレクトリ（`tools/root_portal_template/`）には、ルートドメイン直下に配置する `index.html` と `robots.txt` が格納されています。

## 含まれるファイル

- `index.html` — `tools/build_root_portal.py` により `data/*.json`・静的ページ・`sitemap*.xml` から自動生成されるルートポータル（`WebSite` + `CollectionPage` JSON-LD / OGP / canonical 完備）
- `robots.txt` — クローラー許可と `https://japanslg2026.github.io/nippon_history/sitemap.xml` の案内

---

## 手順 1: 最新の数値で `index.html` を再生成する（PowerShell）

データ更新や `tools/build_static.py` 実行後に、このリポジトリのルートで以下を実行します。

```powershell
python tools/build_root_portal.py
```

---

## 手順 2: GitHub に `japanslg2026/japanslg2026.github.io` を作成する

### 方法 A: GitHub CLI（`gh`）を使う場合

```powershell
# ログインアカウントが japanslg2026 であることを確認
gh auth status

# リモートリポジトリ存在確認（まだ未作成なら not found になります）
git ls-remote https://github.com/japanslg2026/japanslg2026.github.io.git

# 公開リポジトリを作成
gh repo create japanslg2026/japanslg2026.github.io --public --description "Portal for Nippon History & Sengoku SLG"
```

### 方法 B: GitHub Web UI を使う場合

1. `japanslg2026` アカウントで GitHub にログインし、`https://github.com/new` を開きます。
2. **Repository name** に `japanslg2026.github.io` を入力します。
3. **Public** を選択し、**Create repository** をクリックします（`README` 等の初期ファイルは追加不要です）。

---

## 手順 3: テンプレートを配置して `main` ブランチへ push する（PowerShell）

本体リポジトリとは**別フォルダ**（例: `..\japanslg2026.github.io`）を作成して push します。

```powershell
# 本体リポジトリのルートで実行する想定
$TemplateDir = Resolve-Path ".\tools\root_portal_template"
$WorkDir = Join-Path (Split-Path -Parent (Get-Location)) "japanslg2026.github.io"

New-Item -ItemType Directory -Force -Path $WorkDir | Out-Null
Copy-Item -Path (Join-Path $TemplateDir "index.html") -Destination $WorkDir -Force
Copy-Item -Path (Join-Path $TemplateDir "robots.txt") -Destination $WorkDir -Force

Push-Location $WorkDir
git init -b main
git add index.html robots.txt
git commit -m "Publish root portal for japanslg2026.github.io"
git remote add origin https://github.com/japanslg2026/japanslg2026.github.io.git
git push -u origin main
Pop-Location
```

> 既に `..\japanslg2026.github.io` をクローン済みの場合は、`Copy-Item` で上書きしてから `git add index.html robots.txt`、`git commit`、`git push` のみ実行してください。

---

## 手順 4: GitHub Pages の公開と `200 OK` を確認する（PowerShell）

`japanslg2026.github.io` はユーザーサイト用リポジトリのため、通常は `main` ブランチの `/ (root)` から自動公開されます。反映されない場合は GitHub リポジトリの **Settings → Pages → Build and deployment** で `Source: Deploy from a branch`、`Branch: main / (root)` を確認してください。

push から 1〜2 分ほど待って、以下を実行して `200 OK` を確認します。

```powershell
$urls = @(
  "https://japanslg2026.github.io/",
  "https://japanslg2026.github.io/robots.txt",
  "https://japanslg2026.github.io/nippon_history/",
  "https://japanslg2026.github.io/nippon_history/sitemap.xml"
)

foreach ($u in $urls) {
  $res = Invoke-WebRequest -Uri $u -Method Head -UseBasicParsing
  "{0} -> HTTP {1}" -f $u, $res.StatusCode
}
```

期待される出力:

```text
https://japanslg2026.github.io/ -> HTTP 200
https://japanslg2026.github.io/robots.txt -> HTTP 200
https://japanslg2026.github.io/nippon_history/ -> HTTP 200
https://japanslg2026.github.io/nippon_history/sitemap.xml -> HTTP 200
```

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Git pre-commit フックを冪等にインストールするスクリプト（Windows / Linux / macOS 対応）

  python tools/setup_hooks.py
"""
import argparse
import os
import stat
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

PRE_COMMIT_HOOK = """#!/bin/sh
# Managed by tools/setup_hooks.py — pre-commit check for release consistency
set -e

staged=$(git diff --cached --name-only --diff-filter=ACMRD)
if [ -z "$staged" ]; then
  exit 0
fi

need_check=0
while IFS= read -r path; do
  case "$path" in
    data/*|js/*|css/*|index.html|japan_slg.html|archive/index.html|tools/build_*.py|tools/release_prep.py)
      need_check=1
      break
      ;;
  esac
done <<EOF
$staged
EOF

if [ "$need_check" -eq 0 ]; then
  exit 0
fi

PYTHON_CMD=""
if command -v python3 >/dev/null 2>&1 && python3 --version >/dev/null 2>&1; then
  PYTHON_CMD="python3"
elif command -v python >/dev/null 2>&1 && python --version >/dev/null 2>&1; then
  PYTHON_CMD="python"
else
  echo "[pre-commit] エラー: Python 3 (python3 / python) が見つかりません。" >&2
  exit 1
fi

echo "[pre-commit] 関連ファイルの変更を検出しました。release_prep.py --check を実行中..."
if ! "$PYTHON_CMD" tools/release_prep.py --check; then
  echo "" >&2
  echo "[pre-commit] コミットを中止しました（データ・派生JSON・キャッシュバスター・サイトマップが不整合です）。" >&2
  echo "  以下を実行して更新ファイルをステージしてから再度コミットしてください:" >&2
  echo "    $PYTHON_CMD tools/release_prep.py && git add data/officers_lite.json data/officers_lore.json scenario/ archive/ sitemap*.xml index.html japan_slg.html assets/kamons.js js/" >&2
  exit 1
fi
"""


def resolve_hook_path():
    """Return the pre-commit hook path, honoring git worktrees if present."""
    try:
        res = subprocess.run(
            ['git', 'rev-parse', '--git-path', 'hooks/pre-commit'],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        )
        rel = res.stdout.strip()
        if rel:
            return rel if os.path.isabs(rel) else os.path.join(ROOT, rel)
    except (OSError, subprocess.CalledProcessError):
        pass
    return os.path.join(ROOT, '.git', 'hooks', 'pre-commit')


def install_pre_commit(hook_path):
    """Idempotently write .git/hooks/pre-commit with LF line endings and +x mode."""
    os.makedirs(os.path.dirname(hook_path), exist_ok=True)
    expected = PRE_COMMIT_HOOK.encode('utf-8')
    existed = os.path.exists(hook_path)
    content_same = False
    if existed:
        with open(hook_path, 'rb') as f:
            content_same = f.read() == expected

    if not content_same:
        with open(hook_path, 'wb') as f:
            f.write(expected)

    mode_changed = False
    if os.name != 'nt':
        current_mode = os.stat(hook_path).st_mode
        desired_mode = current_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH
        if current_mode != desired_mode:
            os.chmod(hook_path, desired_mode)
            mode_changed = True

    rel_display = os.path.relpath(hook_path, ROOT).replace('\\', '/')
    if content_same and not mode_changed:
        print(f'OK: {rel_display} は既に最新です。')
    elif existed:
        print(f'Updated: {rel_display} を更新しました。')
    else:
        print(f'Installed: {rel_display} をインストールしました。')


def main(argv=None):
    parser = argparse.ArgumentParser(description='Git pre-commit フックをインストールする')
    parser.parse_args(argv)
    if not os.path.exists(os.path.join(ROOT, '.git')):
        raise SystemExit('[エラー] .git ディレクトリが見つかりません。Gitリポジトリ直下で実行してください。')
    hook_path = resolve_hook_path()
    install_pre_commit(hook_path)


if __name__ == '__main__':
    main()

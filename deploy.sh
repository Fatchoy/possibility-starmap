#!/usr/bin/env bash
# 推送到 GitHub Pages：https://fatchoy.github.io/possibility-starmap/
set -e
cd "$(dirname "$0")"
git add -A
git commit -m "update $(date '+%Y-%m-%d %H:%M')" || true
git push

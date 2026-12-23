#!/usr/bin/env bash
# A worktree for one change, on its own branch from the latest develop, ready to build and test.
#   tools/new-worktree.sh <branch> <folder>
# node_modules are hard links to this checkout's, so they take no extra space.
set -euo pipefail
branch="${1:?branch}"; folder="${2:?folder}"
main="$(git -C "$(dirname "$0")" worktree list --porcelain | sed -n '1s/^worktree //p')"
git -C "$main" fetch -q origin develop
git -C "$main" worktree add -q --no-track -b "$branch" "$folder" origin/develop
cp -al "$main/frontend/node_modules" "$folder/frontend/node_modules"
rm -rf "$folder/frontend/node_modules/.vite" "$folder/frontend/node_modules/.tmp"
[[ -d "$main/mobile/node_modules" ]] && cp -al "$main/mobile/node_modules" "$folder/mobile/node_modules"
ln -s "$main/.venv" "$folder/.venv"
echo "$folder on $branch"

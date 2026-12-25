#!/usr/bin/env bash
# Rebuild the review's whole environment on a fresh machine, from the repository alone:
#   git clone https://github.com/ejbolts/Relay /home/user/Relay   (skip if it is there)
#   cd /home/user/Relay && git fetch origin feature/app-review-working-notes
#   git show origin/feature/app-review-working-notes:scripts/restore.sh > /tmp/restore.sh && bash /tmp/restore.sh
# SESSION=session_... puts that session's link (instead of the first one's) under the commits and pull requests it makes.
# Optional: names of branches to make worktrees for (without "feature/"); default: every paused change.
set -euo pipefail
MAIN="${MAIN:-/home/user/Relay}"; WT="${WT:-/home/user/wt}"; BASE="${BASE:-/home/user/relay-base}"
NOTES="${NOTES:-/tmp/relay-review}"; SAMPLE="${SAMPLE:-/tmp/relay-sample}"
BASE_COMMIT=6b2d36a1; DOCS=feature/stoic-hamilton-f897y8; SAVED=feature/app-review-working-notes
declare -A FOLDER=( [safe-exercise-removal]=safe-removal [keep-back-off-weights]=back-off [back-closes-menus]=back-menus
  [home-text-in-one-piece]=home-wraps [keep-unsaved-split]=unsaved [split-editor-in-one-piece]=split-wraps
  [no-false-empty]=no-false-empty [instant-exercise-picker]=picker [lighter-live-rings]=live-rings
  [narrow-record-rebuilds]=narrow-records [faster-awards]=faster-awards [weekly-streak]=weekly-streak
  [rewards-allow-rest]=rest-rewards [keep-unlocked-rewards]=unlock-queue [two-step-sign-up]=signup [kinder-weekly-review]=weekly-review )
cd "$MAIN"; step() { echo "$(date -u +%T) $*"; }
step 'Download the history'
# Without the pictures branch (560 MB): push-media.sh fetches what it needs of it.
git config --unset-all remote.origin.fetch || true
git config --add remote.origin.fetch '+refs/heads/*:refs/remotes/origin/*'; git config --add remote.origin.fetch '^refs/heads/pr-media'
if [ "$(git rev-parse --is-shallow-repository)" = true ]; then git fetch -q --unshallow origin; else git fetch -q origin; fi
git checkout -q "$DOCS" 2>/dev/null || git checkout -q -b "$DOCS" --track "origin/$DOCS"
step 'Install packages'
[ -x .venv/bin/python ] || { python3.12 -m venv .venv; .venv/bin/pip install -q -e '.[dev]' pillow; }
[ -d frontend/node_modules ] || (cd frontend && npm ci --no-audit --no-fund >/dev/null)
[ -d mobile/node_modules ] || (cd mobile && npm ci --no-audit --no-fund >/dev/null) || echo "mobile packages failed: only needed for its checks"
mkdir -p "$NOTES" "$WT"; step 'Notes, untouched build and work folders'
git archive "origin/$SAVED" notes scripts patches | tar x -C "$NOTES"
cp -r "$NOTES"/notes/. "$NOTES"/scripts/. "$NOTES"/ && rm -rf "$NOTES/notes" "$NOTES/scripts"
[ -z "${SESSION:-}" ] || sed -i "s#claude.ai/code/session_[A-Za-z0-9]*#claude.ai/code/$SESSION#g" "$NOTES"/*.sh "$NOTES"/*.py "$NOTES/BUILDER.md"
mkdir -p "$NOTES/a-wrap" "$NOTES/media"; gunzip -c "$NOTES/wrap-baseline.json.gz" > "$NOTES/a-wrap/baseline.json"
tree() { # <commit or branch> <folder>
  cp -al "$MAIN/frontend/node_modules" "$1/frontend/node_modules"; rm -rf "$1"/frontend/node_modules/.vite "$1"/frontend/node_modules/.tmp
  [ -d "$MAIN/mobile/node_modules" ] && cp -al "$MAIN/mobile/node_modules" "$1/mobile/node_modules"
  ln -s "$MAIN/.venv" "$1/.venv"
}
if [ ! -d "$BASE" ]; then git worktree add -q --detach "$BASE" "$BASE_COMMIT"; tree "$BASE"; (cd "$BASE/frontend" && npm run build >/dev/null); fi
[ $# -gt 0 ] || set -- "${!FOLDER[@]}"
for b in "$@"; do
  f="$WT/${FOLDER[$b]:-$b}"; [ -d "$f" ] && continue
  git worktree add -q -B "feature/$b" "$f" "origin/feature/$b"; git -C "$f" branch -q --set-upstream-to="origin/feature/$b"; tree "$f"
done
if [ ! -d "$WT/preview" ]; then
  git worktree add -q -b tmp/preview "$WT/preview" origin/develop; tree "$WT/preview"; git archive "origin/$SAVED" preview | tar x -C "$WT/preview"
fi
step 'Sample data (about 2 minutes)'
[ -f "$SAMPLE/relay.db" ] || .venv/bin/python docs/reviews/2026-12-24-app-review/tools/seed_accounts.py "$SAMPLE"
[ -f "${HEAVY:-/tmp/relay-heavy}/relay.db" ] || .venv/bin/python measure/server/seed.py "${HEAVY:-/tmp/relay-heavy}"
step 'Done'; git worktree list; echo "Ready. Read $NOTES/HANDOVER.md and docs/reviews/2026-12-24-app-review/STATUS.md"

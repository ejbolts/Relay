#!/usr/bin/env bash
# Saves the working notes, helper scripts and the preview's source on feature/app-review-working-notes (no pull request).
set -euo pipefail
W=/home/user/wt/notes; B=feature/app-review-working-notes
cd /home/user/Relay
[ -d $W ] || git worktree add -q --no-checkout -b $B $W origin/develop
cd $W; git read-tree --empty; find . -mindepth 1 -maxdepth 1 ! -name .git -exec rm -rf {} +
S=/tmp/relay-review
mkdir -p notes scripts patches preview
cp $S/*.md notes/; for d in r1 r2 r3; do mkdir -p notes/$d; find $S/$d -maxdepth 1 -type f -size -400k \( -name '*.md' -o -name '*.patch' -o -name '*.txt' \) -exec cp {} notes/$d/ \;; done; mkdir -p notes/pr; cp $S/pr/*.md notes/pr/ 
cp $S/*.sh $S/*.py scripts/; mkdir -p scripts/r3/mix; cp $S/r3/*.sh scripts/r3/ 2>/dev/null || true; cp $S/r3/mix/*.sh scripts/r3/mix/ 2>/dev/null || true; sed -i 's/|hotmail//' scripts/open-pr.sh
cp $S/b-proposer/prototype.patch patches/b-proposer-prototype.patch; cp $S/b-ch2/with-corrections.patch patches/b-with-corrections.patch
cp $S/b-challenger-1/*.patch patches/ 2>/dev/null || true
mkdir -p notes/wip; cp $S/wip/*.patch notes/wip/ 2>/dev/null || true
for d in b-proposer b-ch2 b-browser b-challenger-1 a-nav a-proposer a-ch2 weekly-streak unlock-queue faster-awards build-narrow-records back-menus back-off safe-removal picker live-rings home-wraps unsaved split-wraps no-false-empty rest-rewards; do
  [ -d $S/$d ] || continue; mkdir -p scripts/$d
  find $S/$d -maxdepth 2 -type f \( -name '*.mjs' -o -name '*.py' -o -name '*.sh' -o -name '*.js' \) -size -60k -not -path '*node_modules*' -exec cp {} scripts/$d/ \;
done
gzip -9 -c $S/a-wrap/baseline.json > notes/wrap-baseline.json.gz
git -C /home/user/wt/preview archive HEAD preview | tar x -C . 
cat > README.md <<'M'
# Working notes of the app review, December 2026

Not for merging and without a pull request: it only keeps the review's working files safe while the review runs, and is
deleted when it ends. The result is in `docs/reviews/2026-12-24-app-review/` on `feature/stoic-hamilton-f897y8`.

- `notes/`: briefs for builders and reviewers, debate papers (`r1`, `r2`), build and review reports and handovers (`r3`),
  pull request texts. Copy to `/tmp/relay-review/` to continue.
- `scripts/`, `patches/`: helpers and prototypes. Copy to `/tmp/relay-review/` as well.
- `scripts/restore.sh`: rebuilds the whole environment on a fresh machine; how to run it is in its first lines.
- `preview/`: the interactive preview's source; it belongs on a local branch that combines the review's pull requests.
M
! grep -rlE "[a-z0-9.]+@(hotmail|gmail)|\.ts\.net/|192\.168\.|ghp_|github_pat" . --exclude-dir=.git --exclude=backup-notes.sh || { echo "PRIVATE?"; exit 1; }
git add -A; git commit -qm "Save the review's working notes

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W" || true
git push -q -u origin $B && git log --oneline -1 && git ls-files | wc -l && du -sh --exclude=.git .

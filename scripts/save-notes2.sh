#!/usr/bin/env bash
# Saves the second machine's notes (only its own files) on feature/app-review-second-machine-notes, a branch without a pull request.
set -euo pipefail
W=/home/user/wt/notes2; S=/tmp/relay-review
D="chk-e5 live-after-undo split-day-order 722-late-answer-fix undo-splits-fix same-day-order save-shows no-photo-left ranking-assisted calendar-keyboard"
mkdir -p $W/notes/r3 $W/notes/pr $W/scripts
cp $S/SECOND-BRIEF.md $S/SECOND-LOG.md $W/notes/ 2>/dev/null || true
cp $S/save-notes2.sh $W/scripts/
for f in $D; do cp $S/r3/$f.md $W/notes/r3/ 2>/dev/null || true; cp $S/pr/$f.md $W/notes/pr/ 2>/dev/null || true; done
find $S/r3 -maxdepth 1 -name 'review-*.md' -newer $S/SECOND-BRIEF.md -exec cp {} $W/notes/r3/ \;
find $S/r3 -maxdepth 1 \( -name 'handover-*.md' -o -name 'memory*.md' \) -newer $S/SECOND-BRIEF.md -exec cp {} $W/notes/r3/ \;
for d in $D rev-astra-730 rev-cardio memory rev-less-before-2 rev-back-one-place rev-finish-popup; do
  [ -d $S/$d ] || continue; mkdir -p $W/scripts/$d
  find $S/$d -maxdepth 1 -type f \( -name '*.mjs' -o -name '*.py' -o -name '*.sh' -o -name '*.js' \) -size -60k -exec cp {} $W/scripts/$d/ \;
done
cd $W
! grep -rnE "[a-z0-9.]+@(hotmail|gmail)|\.ts\.net/|192\.168\.|ghp_|github_pat" . --exclude-dir=.git --exclude=save-notes2.sh || { echo "PRIVATE?"; exit 1; }
git add -A; git diff --cached --quiet || git commit -qm "Save the second machine's notes

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01E9xbzb9pEeMXiruaH5hW1y"
git push -q -u origin feature/app-review-second-machine-notes; git log --oneline -1

#!/usr/bin/env bash
# preview-merge.sh <numbers…>: merge the heads of these pull requests into tmp/preview, one commit each; stops at the first conflict.
# rr: run git with rerere; its folder is only in the shared repository while git runs, because its presence switches rerere on for every worktree.
R=/home/user/Relay/.git/rr-cache; K=/tmp/relay-review/r3/rr-cache; W=/home/user/wt/preview; mkdir -p $K
rr() { mv $K $R; taskset -c 2,3 nice -n 10 git -C $W -c rerere.enabled=true "$@"; local c=$?; mv $R $K; return $c; }
MSG='

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W'
if [ "$1" = commit ]; then rr commit -q --no-edit && git -C $W log -1 --format='%h %s'; exit; fi
for n in "$@"; do
  ref=$(awk -v n=$n '$1==n{print $2}' /tmp/relay-review/prs.txt); [ "$n" = 676 ] && ref=feature/epic-bell-gy9gat; [ -z "$ref" ] && ref=$(gh api repos/ejbolts/relay/pulls/$n --jq .head.ref)
  git -C $W merge-base --is-ancestor origin/$ref HEAD && { echo "#$n already in"; continue; }
  if rr merge -q -m "Merge #$n $ref into tmp/preview$MSG" origin/$ref >/tmp/relay-review/r3/preview-merge.log 2>&1; then echo "#$n merged $(git -C $W rev-parse --short HEAD)"
  else echo "#$n CONFLICT"; git -C $W status --short | grep -E '^(UU|AA|DU|UD|AU|UA)'; tail -3 /tmp/relay-review/r3/preview-merge.log; exit 1; fi
done

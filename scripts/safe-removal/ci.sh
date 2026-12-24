#!/bin/bash
# Waits for GitHub's checks on both heads, then prints them.
cd /home/user/wt/sign-out; R=$(git remote get-url origin | sed -E 's#.*[:/]([^/]+/[^/]+?)(\.git)?$#\1#;s#\.git$##')
for i in $(seq 1 50); do
  out=$(for s in $(git rev-parse origin/feature/safe-exercise-removal origin/feature/sign-out-keeps-workout); do gh api "repos/$R/commits/$s/check-runs" -q ".check_runs[]|\"${s:0:8} \(.name): \(.status) \(.conclusion)\""; done)
  [ "$(echo "$out" | grep -c completed)" -ge 8 ] && break; sleep 30
done; echo "$out"

#!/usr/bin/env bash
# Which feature branches conflict with each other when merged into develop one after another?
cd /home/user/Relay; git fetch -q origin develop feature/epic-bell-gy9gat 2>/dev/null
b=("$@"); [ ${#b[@]} -eq 0 ] && mapfile -t b < <(git for-each-ref --format='%(refname:short)' refs/heads/feature | grep -v stoic-hamilton; echo origin/feature/epic-bell-gy9gat)
for ((i=0;i<${#b[@]};i++)); do for ((j=i+1;j<${#b[@]};j++)); do
  [ "$(git rev-parse ${b[i]})" = "$(git rev-parse origin/develop)" ] && continue
  [ "$(git rev-parse ${b[j]})" = "$(git rev-parse origin/develop)" ] && continue
  o=$(git merge-tree --write-tree --name-only --messages "${b[i]}" "${b[j]}" 2>&1) || echo "CONFLICT ${b[i]} x ${b[j]}: $(echo "$o" | grep '^CONFLICT' | sed 's/.* in //' | sort -u | tr '\n' ' ')"
done; done; echo checked ${#b[@]} branches

#!/usr/bin/env bash
# Add files to the permanent pr-media branch under app-review-2026-12-24/<change>/ and print pinned raw URLs.
#   push-media.sh <change> file...
set -euo pipefail
change="$1"; shift
cd /home/user/Relay
exec 9>/tmp/relay-review/pr-media.lock; flock 9
git fetch -q --depth=1 origin pr-media
export GIT_INDEX_FILE=/tmp/relay-review/pr-media.index; rm -f "$GIT_INDEX_FILE"
parent=$(git rev-parse FETCH_HEAD)
git read-tree "$parent"
for f in "$@"; do
  b=$(git hash-object -w "$f"); git update-index --add --cacheinfo "100644,$b,app-review-2026-12-24/$change/$(basename "$f")"
done
tree=$(git write-tree)
commit=$(printf 'Add pictures for %s\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W\n' "$change" | git commit-tree "$tree" -p "$parent")
git push -q origin "$commit:refs/heads/pr-media"
for f in "$@"; do echo "https://raw.githubusercontent.com/ejbolts/Relay/$commit/app-review-2026-12-24/$change/$(basename "$f")"; done

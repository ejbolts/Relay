#!/usr/bin/env bash
# open-pr.sh <branch> <title> <body.md>: checks every link and private strings, then opens a ready pull request into develop.
set -euo pipefail
branch="$1"; title="$2"; body="$3"
if grep -nEi 'ts\.net|100\.[0-9]+\.[0-9]+\.|192\.168|/tmp/|/home/' "$body"; then echo "private or local text"; exit 1; fi
grep -q '^Platforms: ' "$body" || { echo "no Platforms line"; exit 1; }
for u in $(grep -oE 'https://(raw\.githubusercontent|github)\.com/[^ )"]+' "$body" | sort -u); do c=$(curl -s -o /dev/null -w '%{http_code}' -L "$u"); [ "$c" = 200 ] || { echo "BAD $c $u"; exit 1; }; done
full="$body.full"; { cat "$body"; printf '\n---\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n\nhttps://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W\n'; } > "$full"
python3 - "$branch" "$title" "$full" > "$body.json" <<'P'
import json,sys
print(json.dumps({"head":sys.argv[1],"base":"develop","title":sys.argv[2],"body":open(sys.argv[3]).read(),"draft":False}))
P
gh api repos/ejbolts/relay/pulls --input "$body.json" --jq '"\(.number) \(.html_url) \(.mergeable_state)"'

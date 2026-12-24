#!/usr/bin/env bash
# fix-pr-text.sh <number> <change> <body.md> [page]: push the picture page (when asked) and replace the pull request's text.
set -euo pipefail
n=$1; change=$2; body=$3; cd /tmp/relay-review/pr
title=$(gh api repos/ejbolts/Relay/pulls/$n --jq .title)
[ "${4:-}" = page ] && python3 ../pictures.py page "$change" "$body" "$title" "$n"
python3 ../pictures.py text "$change" "$body" > "new-$change.md"
printf '\n---\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n\nhttps://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W\n' >> "new-$change.md"
cp "new-$change.md" "$change.text.md.full"
python3 -c 'import json,sys; print(json.dumps({"body": open(sys.argv[1]).read()}))' "new-$change.md" > "new-$change.json"
gh api -X PATCH repos/ejbolts/Relay/pulls/$n --input "new-$change.json" --jq '"updated #\(.number)"'

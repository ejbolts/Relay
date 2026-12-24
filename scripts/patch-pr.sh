#!/usr/bin/env bash
# patch-pr.sh <number> <change> <old text> <new text>: change one sentence of an open pull request, from our own copy of
# its text (never from what GitHub sends back: this environment alters links), and compare afterwards.
set -euo pipefail
cd /tmp/relay-review/pr; f=$2.text.md.full
python3 - "$f" "$3" "$4" <<'P'
import json,sys
f,old,new=sys.argv[1:]; s=open(f).read(); assert s.count(old)==1, s.count(old)
s=s.replace(old,new); assert '{{' not in s; open(f,'w').write(s); json.dump({"body":s},open(f+'.patch.json','w'))
P
gh api -X PATCH repos/ejbolts/Relay/pulls/$1 --input "$f.patch.json" --jq '"updated #\(.number)"'
diff <(gh api repos/ejbolts/Relay/pulls/$1 --jq .body) "$f" > /dev/null && echo identical || echo "DIFFERS: look"

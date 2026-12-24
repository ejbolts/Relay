# ci.sh <title> <body> files... : commit those files with the session's trailer and push
cd /home/user/wt/no-false-empty; t="$1"; b="$2"; shift 2; git add -- "$@" && git commit -q -F - <<M && git push -q origin feature/no-false-empty 2>&1 | tail -2
$t

$b

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
M
git log --oneline -1; git status -sb | head -3

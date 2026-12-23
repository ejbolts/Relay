#!/usr/bin/env bash
# Every suite, builds alternating, one at a time: measure/compare.sh <out> <label=checkout>...
set -u
out=$1; shift
here=$(cd "$(dirname "$0")/.." && pwd)
python="$here/.venv/bin/python"
suites=${SUITES:-"server first-poor first-4g back-poor back-4g tabs flaky lost dropped"}
rounds=${ROUNDS:-2}
port=${PORT:-8101}
run() { # label root cap command...
  local label=$1 root=$2 cap=$3; shift 3
  "$python" "$here/measure/server/lock.py" $lane timeout 300 "$python" "$here/measure/serve.py" \
    --root "$root" --cap "$cap" --port "$port" -- "$@" --label "$label" 2>>"$out.log" |
    grep '^{' >>"$out"
}
web="$here/measure/web"
for ((round = 0; round < rounds; round++)); do
  for suite in $suites; do
    # These check what was saved, not how fast, so they can share the machine with builds.
    case $suite in flaky | lost | dropped) lane=--work ;; *) lane= ;; esac
    for build in "$@"; do
      label=${build%%=*}; root=${build#*=}
      case $suite in
        server) run "$label" "$root" prodcal "$python" "$here/measure/server/bench.py" --port "$port" --repeats 3 ;;
        first-*) run "$label" "$root" prodcal node "$web/open.mjs" --app "$port" --link "${suite#first-}" --runs 3 ;;
        back-*) run "$label" "$root" prodcal node "$web/open.mjs" --app "$port" --link "${suite#back-}" --visit back --runs 2 ;;
        tabs) run "$label" "$root" none node "$web/smooth.mjs" --app "$port" --runs 5 ;;
        flaky) run "$label" "$root" prodlike node "$web/flaky.mjs" --app "$port" --runs 3 --seed $((1000 + round * 3)) ;;
        lost) run "$label" "$root" prodlike node "$web/flaky.mjs" --app "$port" --mode lost-answer --runs 2 ;;
        dropped) run "$label" "$root" prodlike node "$web/flaky.mjs" --app "$port" --mode dropped --runs 2 ;;
      esac
    done
  done
done

#!/usr/bin/env bash
# all.sh <numbers…>: from merged branches to a tested dist. Merges these pull requests into tmp/preview (local), then takes
# one place of heavy.sh for each of: tests.sh, preview/refresh.sh (record, compare, build), browser.sh.
#   all.sh --from tests|refresh|browser <numbers…>   goes on from there
O=/tmp/relay-review/r3/mix; W=/home/user/wt/preview; F=/tmp/relay-review/r3/when-free.sh; from=merge
[ "$1" = --from ] && { from=$2; shift 2; }
say() { echo "== $* ($(date -u +%H:%M))"; }
[ $from = merge ] && { say merge; git -C /home/user/Relay fetch -q origin; /tmp/relay-review/r3/preview-merge.sh "$@" || exit 1; from=tests; }
[ $from = tests ] && { say types and tests; $F $O/tests.sh "$@" || exit 1; from=refresh; }
[ $from = refresh ] && { say record, compare, build; $F $W/preview/refresh.sh > $O/refresh.log 2>&1; grep -E 'agree|DIFFERS|^   \.|files,|Problem|differently|rror' $O/refresh.log | cut -c1-200; }
say browser; $F $O/browser.sh

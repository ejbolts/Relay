#!/usr/bin/env bash
# CI state of every open review pull request
for n in $(gh api 'repos/ejbolts/relay/pulls?state=open&per_page=100' --jq '.[]|.number'); do
 h=$(gh api repos/ejbolts/relay/pulls/$n --jq '.head.sha+" "+(.mergeable|tostring)+" "+.mergeable_state+" "+.head.ref'); sha=${h%% *}
 echo "#$n ${h#* } | $(gh api "repos/ejbolts/relay/commits/$sha/check-runs?per_page=100" --jq '[.check_runs[]|.name+"="+(.conclusion//.status)]|join(", ")')"
done

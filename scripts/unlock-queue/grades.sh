# grades.sh <css|-> <tag>: the other grades' labels
cd /tmp/relay-review/unlock-queue
SC=${3:-dark}; for g in common rare epic legendary badge challenge; do FAKE=$(cat fake-$g.json) STEP=3000 taskset -c 2,3 node contrast.mjs ${PORT:-8273} $1 $2-$g $SC 320x568,390x844,1440x900 & done; wait
/home/user/Relay/.venv/bin/python contrast.py ct/$2-{common,rare,epic,legendary,badge,challenge}-$SC.json

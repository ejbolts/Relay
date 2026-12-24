cd /tmp/relay-review/unlock-queue; rm -rf video5
/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh 8274 /home/user/wt/unlock-queue > serve-8274.log 2>&1 & S=$!
until curl -s -o /dev/null http://127.0.0.1:8274/api/health; do sleep 0.5; done
timeout 120 node record.mjs 8274 "Back Squat" 145 video5 > rec5.txt 2>&1
kill -TERM $S; echo recorded >> rec5.txt
timeout 90 node fps.mjs 8273 new3
echo end

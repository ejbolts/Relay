cd /tmp/relay-review/home-wraps; T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools
setsid nohup bash $T/serve.sh 8282 /home/user/wt/home-wraps > serve-8282.log 2>&1 < /dev/null &
for i in $(seq 40); do sleep 2; [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8282/)" = 200 ] && break; done
pgrep -f "uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8282" > serve-8282.pid; cat serve-8282.pid

#!/usr/bin/env bash
# serve2.sh <port A> <folder A> <port B> <folder B>: two builds on ONE private copy of the sample data and one cookie name, as before and after an update.
set -euo pipefail
data="$(mktemp -d /tmp/relay-serve2-XXXX)"; cp -a /tmp/relay-sample/. "$data/"
trap 'kill ${p1:-} ${p2:-} 2>/dev/null || true; rm -rf "$data"' EXIT INT TERM
export GYM_DATA_DIR="$data" GYM_DATABASE_PATH="$data/relay.db" GYM_SEED_SAMPLE_DATA=false GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH="$data/vapid.pem" GYM_SESSION_COOKIE=relay_two
export GYM_ALLOW_REGISTRATION=true GYM_REGISTRATION_INVITE_CODE=RELAY-SAMPLE GYM_YOUTUBE_MOCK_MODE=true GYM_VIDEO_UPLOADS=everyone
run() { cd "$2"; PYTHONPATH="$2/backend" "$2/.venv/bin/python" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port "$1" --no-access-log --timeout-keep-alive 15 & }
cd "$2"; PYTHONPATH="$2/backend" "$2/.venv/bin/python" -m alembic upgrade head > "$data/alembic.log" 2>&1 || cat "$data/alembic.log"
run "$1" "$2"; p1=$!; sleep 2; run "$3" "$4"; p2=$!; wait

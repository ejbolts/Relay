#!/usr/bin/env bash
# Run a checkout's built app on a private copy of the sample snapshot (loopback only).
#   tools/serve.sh <port> [checkout] [snapshot]
# Build first: (cd <checkout>/frontend && npm run build). Ctrl+C stops it and deletes the copy.
set -euo pipefail
port="${1:?port}"
here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "${2:-$here/../../../..}" && pwd)"
snapshot="${3:-/tmp/relay-sample}"
python="${RELAY_PYTHON:-$root/.venv/bin/python}"
data="$(mktemp -d "${TMPDIR:-/tmp}/relay-serve-$port-XXXX")"
trap 'kill "${pid:-0}" 2>/dev/null || true; rm -rf "$data"' EXIT INT TERM
cp -a "$snapshot/." "$data/"
cd "$root"
export GYM_DATA_DIR="$data" GYM_DATABASE_PATH="$data/relay.db" GYM_SEED_SAMPLE_DATA=false
export GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH="$data/vapid.pem" GYM_SESSION_COOKIE="relay_$port"
export GYM_ALLOW_REGISTRATION=true GYM_REGISTRATION_INVITE_CODE=RELAY-SAMPLE
export GYM_YOUTUBE_MOCK_MODE=true GYM_VIDEO_UPLOADS=everyone PYTHONPATH="$root/backend"
"$python" -m alembic upgrade head >"$data/alembic.log" 2>&1 || cat "$data/alembic.log"
"$python" -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port "$port" \
  --no-access-log --timeout-keep-alive 15 &
pid=$!
wait "$pid"

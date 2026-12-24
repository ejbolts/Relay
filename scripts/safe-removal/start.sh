#!/bin/bash
# start.sh <port> <checkout>: seqserver on a copy of the sample data (loopback)
port=$1; root=$2; data=/tmp/relay-review/safe-removal/r2-real/data-$port
rm -rf "/tmp/relay-review/safe-removal/r2-real/data-$port"; mkdir -p $data; cp -a /tmp/relay-sample/. $data/
cd $root
export GYM_DATA_DIR=$data GYM_DATABASE_PATH=$data/relay.db GYM_SEED_SAMPLE_DATA=false GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=$data/vapid.pem GYM_SESSION_COOKIE=relay_$port GYM_YOUTUBE_MOCK_MODE=true PYTHONPATH=$root/backend:/tmp/relay-review/safe-removal/r2-real
taskset -c 2,3 $root/.venv/bin/python -m alembic upgrade head > $data/alembic.log 2>&1
exec taskset -c 2,3 $root/.venv/bin/python -m uvicorn seqserver:app --host 127.0.0.1 --port $port --no-access-log

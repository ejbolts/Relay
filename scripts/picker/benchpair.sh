for p in 8372 8371 8371 8372; do echo "== $p"; node /tmp/relay-review/b-browser/bench.mjs --port $p --account sample-regular --runs 2 --only workout; done

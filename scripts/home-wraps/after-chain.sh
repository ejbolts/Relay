cd /tmp/relay-review/home-wraps
for part in home half block legend reaction; do timeout 400 taskset -c 2,3 node media.mjs 8282 after sample-regular $part; done > media-after.log 2>&1
timeout 200 taskset -c 2,3 node gif.mjs 8282 after > gif-after.log 2>&1; echo CHAIN >> media-after.log

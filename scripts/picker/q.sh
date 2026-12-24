cd /tmp/relay-review/picker
export RAW=raw2.jsonl
./lane.sh t3-regular-a.log node time.mjs sample-regular 4 3 8267,8268
./lane.sh t3-heavy-a.log node time.mjs sample-heavy 4 3 8267,8268
./lane.sh t4-regular.log node time.mjs sample-regular 4 3 8369,8370
./lane.sh t3-regular-b.log node time.mjs sample-regular 4 3 8268,8267
./lane.sh t3-heavy-b.log node time.mjs sample-heavy 4 3 8268,8267
./lane.sh t4-heavy.log node time.mjs sample-heavy 4 3 8369,8370
./lane.sh gif-before.log node gif.mjs 8267 before 4
./lane.sh gif-after.log node gif.mjs 8268 after 4

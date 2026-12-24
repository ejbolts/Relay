cd /tmp/relay-review/no-false-empty; rm -f sizes.log
for d in 340x700 350x700 370x780 380x800 400x860 410x880 420x900 430x932; do timeout 200 taskset -c 2,3 node media.mjs 8269 after $d light sizes home:fail:all training:fail:all body:fail:checkins >> sizes.log 2>&1; done; echo done >> sizes.log

cd /tmp/relay-review/no-false-empty; rm -f final.log final.done
r() { local o=$1; shift; timeout 700 taskset -c 2,3 "$@" > $o 2>&1; echo "$(date +%H:%M) $o $?" >> final.log; }
r fin-sweep.log node sweep.mjs 8269 sample-regular fail:all,fail:dashboard,fail:workouts,fail:records,fail:checkins,fail:exercises,hang:all
r fin-warm.log node sweep.mjs 8269 sample-regular offline:all,fail:all 1
r fin-late.log node latefail.mjs 8269 sample-regular
r fin-cls.log node cls2.mjs 8270,8269 sample-regular 1500 2 390x844 Training,Body loaded
r fin-tab-body.log node settle.mjs 8270,8269 sample-regular 6 body warm
r fin-tab-history.log node settle.mjs 8270,8269 sample-regular 6 history warm
for a in sample-heavy sample-regular; do r fin-flash-$a.log node opencmp.mjs 8270,8269 $a 9 4 0 flash-$a; done
for a in sample-heavy sample-regular; do r fin-alt-$a.log node opencmp.mjs 8269,8469 $a 9 4 0 alt-$a; done
for d in 340x700 350x700 370x780 380x800 400x860 410x880 420x900 430x932; do r fin-size-$d.log node media.mjs 8269 after $d light sizes home:fail:all training:fail:all body:fail:checkins; done
echo done > final.done

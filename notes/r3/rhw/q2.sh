cd /tmp/relay-review/r3/rhw
# $1 port $2 tag
r(){ taskset -c 2,3 timeout 170 node home.mjs "$@"; }
r $1 $2 sample-regular half 320,390,440,690 light 16 4200
r $1 $2 sample-regular third 320,390,440 light 16 4200
r $1 $2 sample-regular full 320,390,440,690 light 16 4200
r $1 $2 sample-edge full 320,360,390,440,690 light 16 5200
r $1 $2 sample-edge half 320,360,390,440,690 light 16 5200
r $1 $2 sample-edge third 320,360,390,440 light 16 4200
r $1 $2 sample-regular full 320,360,390,440 light 32 7000
r $1 $2 sample-regular half 360,390 light 32 9000
r $1 $2 sample-heavy half 360,412 dark 16 4200
r $1 $2 sample-heavy half 1440 dark 16 3600
r $1 $2 sample-regular full 360,440,690,1440 dark 16 4000
echo DONE2 $2

cd /home/user/wt/question-differs/mobile; D=src/features/workout; O=/tmp/relay-review/safe-removal/d21
for t in zzasis zzremembers; do timeout 900 npx jest --maxWorkers=1 $D/$t.test.tsx -t "Resume reopens|a resumed save refused" > $O/$t.log 2>&1; echo "== $t $?"; grep "^Tests\|^Time" $O/$t.log; done
rm -f $D/zzasis.test.tsx $D/zzremembers.test.tsx

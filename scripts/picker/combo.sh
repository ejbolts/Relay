#!/bin/bash
# combo.sh name checkout: that checkout plus the other proposed speed changes (the prototype patch without its picker part)
set -e
C=/tmp/relay-review/picker/co-$1; W=$2; rm -rf $C; mkdir -p $C/frontend; cp -r /home/user/wt/picker/backend $C/backend
for f in $(ls -A $W | grep -v '^frontend$\|^backend$\|^\.git$'); do ln -sfn $W/$f $C/$f; done
for f in $(ls -A $W/frontend | grep -v '^dist\|^src$\|^node_modules$'); do cp -a $W/frontend/$f $C/frontend/$f 2>/dev/null || true; done
cp -r $W/frontend/src $C/frontend/src; ln -sfn /home/user/wt/picker/frontend/node_modules $C/frontend/node_modules
cd $C; git init -q . 2>/dev/null; git apply --exclude='*ExercisePicker.tsx' --include='frontend/src/*' -p1 /tmp/relay-review/b-ch2/with-corrections.patch --3way 2>/dev/null || patch -p1 --no-backup-if-mismatch < <(python3 - <<'P'
import re
s=open('/tmp/relay-review/b-ch2/with-corrections.patch').read(); parts=re.split(r'(?=^diff --git )',s,flags=re.M)
print(''.join(p for p in parts if p and 'ExercisePicker.tsx' not in p.split('\n')[0]),end='')
P
)
rm -rf .git; cd frontend; taskset -c 2,3 npx vite build > /tmp/relay-review/picker/build-$1.log 2>&1; tail -1 /tmp/relay-review/picker/build-$1.log

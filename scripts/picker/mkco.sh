#!/bin/bash
# mkco.sh name: builds the worktree as it is now into its own checkout folder that serve.sh can run
set -e
W=/home/user/wt/picker; C=/tmp/relay-review/picker/co-$1; mkdir -p $C/frontend
rm -rf $C/backend; cp -r $W/backend $C/backend
for f in $(ls -A $W | grep -v '^frontend$\|^backend$\|^\.git$'); do ln -sfn $W/$f $C/$f; done
for f in $(ls -A $W/frontend | grep -v '^dist'); do ln -sfn $W/frontend/$f $C/frontend/$f; done
cd $W/frontend; taskset -c 1,2,3 npx vite build --outDir $C/frontend/dist --emptyOutDir > /tmp/relay-review/picker/build-$1.log 2>&1; tail -2 /tmp/relay-review/picker/build-$1.log

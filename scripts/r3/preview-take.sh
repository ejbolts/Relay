#!/usr/bin/env bash
# preview-take.sh <tree>: settle every conflicting file with the version of the clean trial merge, and commit.
W=/home/user/wt/preview; O=/tmp/relay-review/r3/merge-objects; L=/tmp/relay-review/r3/preview-taken.txt
for f in $(git -C $W diff --name-only --diff-filter=U); do
  if GIT_ALTERNATE_OBJECT_DIRECTORIES=$O git -C $W cat-file blob $1:$f > $W/$f.taken 2>/dev/null; then mv $W/$f.taken $W/$f; env -u GIT_ALTERNATE_OBJECT_DIRECTORIES git -C $W add $f; echo "$(git -C $W log -1 --format=%s MERGE_HEAD | cut -c1-60) | $f" >> $L; else rm -f $W/$f.taken; echo "NOT in the trial merge: $f"; fi
done
env -u GIT_ALTERNATE_OBJECT_DIRECTORIES /tmp/relay-review/r3/preview-merge.sh commit

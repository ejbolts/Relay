cd /home/user/wt/split-day-order
for b in $(git branch -r --no-merged HEAD | grep -E 'origin/feature/' | sed 's/ //g' | grep -v notes); do
 git merge-tree --write-tree --name-only HEAD $b >/tmp/mt2 2>/dev/null; r=$?
 [ $r = 0 ] && continue
 git merge-tree --write-tree --name-only origin/feature/home-moves-on-offline $b >/dev/null 2>&1 && echo "$b CONFLICT (mine) $(sed -n '2,/^$/p' /tmp/mt2 | tr '\n' ' ')" || echo "$b conflicts (parent does too)"
done; echo checked

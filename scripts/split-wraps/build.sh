while ! grep -q BUILT /tmp/claude-0/s/417721185367/scratchpad/buildA9.log; do sleep 3; done
cd /home/user/wt/split-wraps/frontend; { time taskset -c 2,3 npm run build; echo BUILT; } > /tmp/claude-0/s/417721185367/scratchpad/buildA18.log 2>&1

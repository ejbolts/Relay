# takes one condition out on both sides and shows which cases go red
cd /home/user/wt/split-day-order
t() { cp backend/app/training_split.py /tmp/ts.keep; cp frontend/src/trainingSplit.ts /tmp/tss.keep; python3 - "$1" <<'P'
import sys
k=sys.argv[1]; p='backend/app/training_split.py'; s=open(p).read(); q='frontend/src/trainingSplit.ts'; t=open(q).read()
def sub(x,a,b): assert x.count(a)==1,(a,x.count(a)); return x.replace(a,b)
if k=='condition': s=sub(s,"        or not _names_done_day(steps, given)\n",""); t=sub(t,"    workouts.length > MOST_WORKOUTS_IN_ANY_ORDER ||\n    !namesDoneDay(steps, given)\n","    workouts.length > MOST_WORKOUTS_IN_ANY_ORDER\n")
if k=='first-undone': s=sub(s,"key=lambda day: (_names_done_day(steps, day), day.moved)","key=lambda day: day.moved"); t=sub(t,"const better = Number(namesDoneDay(steps, best)) - Number(namesDoneDay(steps, day));","const better = 0;")
if k=='limit': s=sub(s,"MOST_WORKOUTS_IN_ANY_ORDER = 4","MOST_WORKOUTS_IN_ANY_ORDER = 9"); t=sub(t,"MOST_WORKOUTS_IN_ANY_ORDER = 4","MOST_WORKOUTS_IN_ANY_ORDER = 9")
if k=='shorter': s=sub(s,"if day.moved < given.moved)","if day.moved != given.moved)"); t=sub(t,"if (day.moved >= given.moved) continue;","if (day.moved === given.moved) continue;")
open(p,'w').write(s); open(q,'w').write(t)
P
echo "== without: $1"; .venv/bin/python -m pytest backend/tests/test_split_follow_cases.py -p no:cacheprovider 2>&1 | grep -E 'passed|failed' ; (cd frontend; npx vitest run --maxWorkers=2 src/upNextDone.test.ts 2>&1 | grep -E '×|Tests'); cp /tmp/ts.keep backend/app/training_split.py; cp /tmp/tss.keep frontend/src/trainingSplit.ts; }
for k in ${@:-condition first-undone shorter limit}; do t $k; done; git status --short

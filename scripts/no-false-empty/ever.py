import json,sys,re
R=re.compile(r"Log your first|Set up split|^0 workouts|log is empty|0 check-ins|first check-in|No working sets|Not logged today|No exercises|milestone|No previous|Set a weekly goal|Set a goal|Set a body|Add friends|Share your profile|No check-ins|No workouts|Rest day|Log a workout to|Log your weight|not trained yet|No measurements|No records|No cardio|nothing|Log your first|yet\b",re.I)
for f in sys.argv[1:]:
    a=json.load(open(f))
    for k,v in a.items():
        n={t:{s:ms for s,ms in l.items() if R.search(s)} for t,l in v['ever'].items()}
        print(f,k,{t:x for t,x in n.items() if x}, v['problems'])

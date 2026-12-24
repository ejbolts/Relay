import json,sys,re
R=re.compile(r"\b0\b|\bNo \b|\bnot\b|yet|empty|first|Set up|Set a|Log a|Log your|Add |–|Loading|loading|could not|Could not|appear here|Rest|rest",re.I)
for f in sys.argv[1:]:
    a=json.load(open(f))
    for k,v in a.items():
        print('=====',f,k,v['problems'])
        for tab,l in v['texts'].items(): 
            if tab in('Social',): continue
            print('  ',tab,':',' | '.join(x[:90] for x in l if R.search(x))[:1500])

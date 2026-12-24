import json,collections,sys
for fn in sys.argv[1:]:
    c=collections.defaultdict(set)
    for l in open(fn):
        if not l.startswith('["'): continue
        try: n,theme,t,size,m,f=json.loads(l)
        except Exception: continue
        if m['side']: c[(n,t,'SIDEWAYS')].add(size)
        if False in m['buttons']: c[(n,t,'BUTTON OUT')].add(size)
        for x in f: c[(n,t,x[:90])].add(size.split('x')[0])
    print('==',fn)
    for k,v in sorted(c.items(),key=str): print(*k,sorted(v) if len(v)<6 else f'{min(v)}..{max(v)} ({len(v)})')

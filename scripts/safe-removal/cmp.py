import json,glob,re,statistics as s
d={}
for f in sorted(glob.glob('bench-*-*.log')):
    k='base' if f.endswith('8277.log') else 'mine'
    t=open(f).read(); load=re.search(r'load average ([\d.]+)',t)
    print(f,'load',load and load.group(1))
    for l in t.splitlines():
        if l.startswith('{'):
            j=json.loads(l)
            if re.search(r'tick-set|add-set|fixed',j['metric']): d.setdefault(j['metric'],{}).setdefault(k,[]).append((j['median'],j['min'],j['max'],j['n']))
for m,v in d.items(): print(m, {k:[f"{a[0]} ({a[1]}-{a[2]}, n{a[3]})" for a in x] for k,x in v.items()})

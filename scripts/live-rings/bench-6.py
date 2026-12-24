import json,re,statistics as s,collections
d=collections.defaultdict(lambda:collections.defaultdict(list))
for l in open('/tmp/relay-review/live-rings/bench.log'):
    m=re.match(r'(826[56]) (r\d+) (\{.*)',l)
    if m and m[2]!='r3':
        j=json.loads(m[3]); d[j['metric']][m[1]].append(j['median'])
for k,v in d.items():
    if re.search(r'tick-set|add-set|minimise|resume|start|resume|picker.open|fixed',k):
        a,b=v['8265'],v['8266']
        if a and b: print(f"{k:32} base {s.median(a):7.0f} ({min(a):.0f}-{max(a):.0f})  new {s.median(b):7.0f} ({min(b):.0f}-{max(b):.0f})  n {len(a)}/{len(b)}")

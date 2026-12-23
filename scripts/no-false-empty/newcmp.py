import json
a,b=[json.load(open(f'new-{p}.json')) for p in (8270,8269)]
for k in a:
    if k in('opening','reopen'): print(k, len(a[k]),len(b[k]), 'last same', a[k][-1]==b[k][-1]); continue
    print(k, 'SAME' if a[k]==b[k] else ('DIFF',a[k] if len(str(a[k]))<900 else '',b[k] if len(str(b[k]))<900 else ''))

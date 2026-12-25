import json
a,b=json.load(open('a-parent.json')),json.load(open('a-branch.json'))
n=[0]
def strip(x):
    if isinstance(x,dict):
        if 'assisted' in x: n[0]+=1; assert x['assisted'] is False
        return {k:strip(v) for k,v in x.items() if k!='assisted'}
    return [strip(v) for v in x] if isinstance(x,list) else x
errors=sum(isinstance(v,str) for v in a.values())
print('answers',len(a),'refused in both',errors,'same',a==strip(b),'bests',n[0])

import json,urllib.request,http.cookiejar,uuid,time,datetime,sys
B='http://127.0.0.1:8267'
def client(u):
    j=http.cookiejar.CookieJar(); o=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(j))
    def call(m,p,b=None,**h):
        r=urllib.request.Request(B+p,method=m,data=json.dumps(b).encode() if b is not None else None,headers={'Content-Type':'application/json','Origin':B,**h})
        t=time.time()
        try:
            with o.open(r) as x: return x.status,json.loads(x.read() or b'null'),round((time.time()-t)*1000)
        except urllib.error.HTTPError as e: return e.code,e.read().decode()[:600],0
    s=call('POST','/api/auth/login',{'username':u,'password':'sample-data-only-1'}); assert s[0]==200,s
    return call
if __name__=='__main__':
    for u in ('sample-regular','sample-edge','sample-heavy'):
        c=client(u); d=datetime.date.today().isoformat()
        s=c('GET','/api/training-split?on_date='+d)[1]
        print(u, s and {k:s[k] for k in ('name','enabled','progression','next_step','next_date')}, 'missed', s and s['missed_days'][-4:], len(s['missed_days']) if s else 0)
    c=client('sample-regular')
    ex=[e for e in c('GET','/api/exercises')[1] if e['kind']=='cardio']
    print('cardio exercises',len(ex),ex[0]['name'])
    w=lambda:len([x for x in c('GET','/api/workouts')[1] if x['workout_date']==d and 'cardio' in x['name'].lower()])
    n=lambda:len([x for x in c('GET','/api/cardio-sessions')[1]]) if c('GET','/api/cardio-sessions')[0]==200 else None
    print('cardio get',c('GET','/api/cardio-sessions')[0],c('GET','/api/cardio')[0])

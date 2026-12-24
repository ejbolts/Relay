"""Every sample account's collection, base (8292) against mine (8291)."""
import json, sqlite3, urllib.request, http.cookiejar, sys
def client(port, name):
    o=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    r=urllib.request.Request(f'http://127.0.0.1:{port}/api/auth/login',json.dumps({'username':name,'password':'sample-data-only-1'}).encode(),{'content-type':'application/json'}); o.open(r).read()
    return lambda p: json.load(o.open(f'http://127.0.0.1:{port}{p}'))
names=[r[0] for r in sqlite3.connect('file:/tmp/relay-sample/relay.db?mode=ro',uri=True).execute("select username from users where username like 'sample-%' order by 1")]
CH=('seven-straight','locked-in','hundred-days','monday-club','iron-habit','iron-legion','four-seasons')
for n in names:
    try: a,b=client(8292,n),client(8291,n)
    except Exception as e: print(n,e); continue
    ua,ub=(c('/api/profile/unlocks')['unlocks'] for c in (a,b))
    ca,cb=(c('/api/profile/collection') for c in (a,b))
    A,B=({x['key']:x for x in c['borders']['borders']} for c in (ca,cb))
    lost=[k for k in A if A[k]['unlocked'] and not B[k]['unlocked']]; moved=[k for k in A if A[k]['unlocked'] and A[k]['unlocked_on']!=B[k]['unlocked_on']]
    gain=[(k,B[k]['unlocked_on']) for k in B if B[k]['unlocked'] and not A[k]['unlocked']]
    same=ca['badges']==cb['badges'] and all({**A[k],'name':0}=={**B[k],'name':0} for k in A if k not in CH)
    print(f"{n:18s} held {sum(x['unlocked'] for x in A.values()):2d} lost {lost} moved {moved} worn same {ca['borders']['selected']==cb['borders']['selected']} rest same {same} celebrations {len(ua)}->{len(ub)} gained {gain}")
    for k in CH:
        if not B[k]['unlocked'] and B[k]['progress']['current']!=A[k]['progress']['current']: print('     ',k,A[k]['progress']['current'],'->',B[k]['progress']['current'],'of',B[k]['progress']['target'], (lambda s:(s['current'],s['current_start'],s['best'],s['active'],s['broken_on']))(B[k]['streak']))

"""note-anchor.py <worktree> <bullet start>: find a place for a release bullet that merges with every open pull request."""
import subprocess,sys,json
w,b=sys.argv[1:3]
def g(*a,**k): return subprocess.run(['git','-C',w,*a],capture_output=True,text=True,**k)
heads=[h for h in subprocess.run(['gh','api','repos/ejbolts/Relay/pulls?state=open&per_page=100','--jq','.[]|select(.number!=678)|.head.ref'],capture_output=True,text=True).stdout.split()]
heads+=sys.argv[3:]
F=(("docs/RELEASE-NOTES.md","- "),("frontend/release.json",'    "'))
def lines(p): return open(f'{w}/{p}').read().split('\n')
n=[l[2:].split(':**')[0]+':**' for l in lines(F[0][0])[20:62] if l.startswith('- **')]
n=[x for x in n if x!=b]
orig={p:lines(p) for p,_ in F}
def put(anchor):
    for p,pre in F:
        L=list(orig[p]); i=next(k for k,l in enumerate(L) if l.startswith(pre+b)); line=L.pop(i)
        j=next((k for k,l in enumerate(L) if l.startswith(pre+anchor)),None)
        if j is None: return False
        L.insert(j+1,line); open(f'{w}/{p}','w').write('\n'.join(L))
    try: json.load(open(f'{w}/{F[1][0]}'))
    except ValueError: return False  # after the last bullet the comma is missing
    return True
head=g('rev-parse','HEAD').stdout.strip()
for a in n:
    if not put(a): continue
    g('add',F[0][0],F[1][0]); t=g('write-tree').stdout.strip(); c=g('commit-tree',t,'-p',head,'-m','x').stdout.strip()
    bad=[h for h in heads if any(p in g('merge-tree','--write-tree','--name-only',c,'origin/'+h).stdout.split('\n\n')[0] for p,_ in F)]
    print(a,len(bad),bad[:3],flush=True)
    if not bad: print('FREE',a); break
else:
    for p,_ in F: open(f'{w}/{p}','w').write('\n'.join(orig[p]))
    g('reset','-q',F[0][0],F[1][0])
    print('NO FREE PLACE: nothing changed. Put the bullet directly after the bullet of a pull request your branch contains (both files), then check with merge-order.py --pairs.')

import subprocess
w='/home/user/wt/split-wraps'; b='**Split editor and Settings:**'
def g(*a): return subprocess.run(['git','-C',w,*a],capture_output=True,text=True)
F=(("docs/RELEASE-NOTES.md","- "),("frontend/release.json",'    "'))
heads=['origin/'+l.split()[1] for l in open('/tmp/relay-review/finishing/prs.txt')]+['origin/feature/finishing-touches']
dev=g('rev-parse','origin/develop').stdout.strip(); a9=g('rev-parse','origin/feature/keep-unsaved-split^{tree}').stdout.strip()
sq=g('commit-tree',a9,'-p',dev,'-m','squash').stdout.strip(); heads.append(sq)
lines=lambda p: open(f'{w}/{p}').read().split('\n'); orig={p:lines(p) for p,_ in F}
n=[l[2:].split(':**')[0]+':**' for l in orig[F[0][0]][20:64] if l.startswith('- **')]; n=[x for x in n if x!=b]; head=g('rev-parse','HEAD').stdout.strip()
for a in n[11:]:
    for p,pre in F:
        L=list(orig[p]); i=next(k for k,l in enumerate(L) if l.startswith(pre+b)); line=L.pop(i); j=next(k for k,l in enumerate(L) if l.startswith(pre+a)); L.insert(j+1,line); open(f'{w}/{p}','w').write('\n'.join(L))
    g('add',F[0][0],F[1][0]); t=g('write-tree').stdout.strip(); c=g('commit-tree',t,'-p',head,'-m','x').stdout.strip(); bad=[]
    for h in heads:
        r=g('merge-tree','--write-tree','--name-only',c,h)
        if r.returncode>1: bad.append('ERR '+h)
        elif any(p in r.stdout.split('\n\n')[0] for p,_ in F): bad.append(h)
    print(a,len(bad),[x[:44] for x in bad[:3]],flush=True)
    if not bad: print('FREE',a); break

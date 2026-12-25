# names.py: which branches import a name from a file that no longer exports it (also the native app, tests, type-only and dynamic imports)?
import re,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
R='/home/user/Relay'
g=lambda *a: subprocess.run(['git','-C',R,*a],capture_output=True,text=True).stdout
gone=[l.split() for l in open('/tmp/relay-review/rev-less-before-2/gone.txt').read().splitlines()]
names=[n for n,_ in gone]; old={n:re.sub(r'^.*/|\.tsx?$','',f) for n,f in gone}
mine=[f for f in g('diff','--name-only','a420bcbf','9c21bf21','--','frontend/src','mobile').split()]
prs=[l.split() for l in open('/tmp/prs.txt')]
br=[(n,'origin/'+b) for n,b in prs if n!='678']+[('new','origin/feature/'+b) for b in ('finish-says-what-you-did','back-one-place','editing-cardio-shows-cardio','loose-ends-together','ticking-one-exercise')]
br+=[('own',b) for b in ('feature/same-day-order','feature/save-shows-at-once','feature/no-photo-left-behind','feature/calendar-keyboard') if g('rev-parse','--verify','-q',b)]
parent={}
def uses(rev):
    out={}
    r=g('grep','-nE','\\b('+'|'.join(names)+')\\b',rev,'--','frontend/src','mobile/src','mobile/app','frontend/scripts')
    for f in {l.split(':')[1] for l in r.splitlines()}:
        t=g('show',f'{rev}:{f}')
        for m in re.finditer(r'(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*[\'"]([^\'"]+)[\'"]',t):
            src=re.sub(r'^.*/','',m[2])
            for n in names:
                if re.search(rf'\b{n}\b',m[1]) and src==old[n]: out[(n,f)]=m[2]
        for n in names:
            if re.search(rf"vi\.mock|jest\.mock|import\(",t) and re.search(rf"(?:mock|import)\(\s*['\"][^'\"]*{old[n]}['\"]",t) and re.search(rf'\b{n}\b',t): out[(n,f,'mock/dynamic')]='?'
    return out
base=uses('a420bcbf')
def one(x):
    n,b=x; return n,b,{k:v for k,v in uses(b).items()}
with ThreadPoolExecutor(3) as p: res=list(p.map(one,br))
print('in the parent (all changed by the branch itself?):')
for k in sorted(base): print('  ',*k,'| file changed by D22-2:',k[1] in mine)
print('elsewhere, in files the branch does not change:')
bad=0
for n,b,u in res:
    for k in sorted(u):
        if k[1] not in mine: print('  #',n,b,*k); bad+=1
print('branches',len(br),'found',bad)
print('in files both change, import not in the parent:')
for n,b,u in res:
    for k in sorted(u):
        if k not in base and k[1] in mine: print('  #',n,b,*k)

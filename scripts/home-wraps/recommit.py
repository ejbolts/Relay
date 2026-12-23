import subprocess,re,sys
R='/home/user/wt/home-wraps'; F='frontend/src/'
def git(*a,inp=None,text=True): return subprocess.run(['git','-C',R,*a],input=inp,capture_output=True,text=text,check=True).stdout
BASE='6b2d36a1'; OLD=git('rev-parse','HEAD').strip(); git('add','-A'); git('commit','-q','--allow-empty','-m','tmp'); TIP=git('rev-parse','HEAD').strip()
def part(f,ranges):
    """Base file with only the changes whose old line lies in ranges."""
    old=git('show',f'{BASE}:{F}{f}').splitlines(True)
    d=git('diff','-U0',BASE,TIP,'--',F+f); i=d.index('@@')
    out=old[:]; hs=[h for h in re.split(r'(?m)^(?=@@ )',d[i:]) if h]; n=0
    for h in reversed(hs):
        a,b=re.match(r'@@ -(\d+)(?:,(\d+))?',h).groups(); a=int(a); b=1 if b is None else int(b)
        if not any(x<=a<=y for x,y in ranges): continue
        add=[l[1:] for l in h.splitlines(True)[1:] if l.startswith('+')]; n+=1
        s=a-1 if b else a
        assert out[s:s+b]==[l[1:] for l in h.splitlines(True)[1:] if l.startswith('-')]
        out[s:s+b]=add
    print(f,n,'of',len(hs)); return ''.join(out)
def put(f,content):
    sha=git('hash-object','-w','--stdin',inp=content).strip(); git('update-index','--add','--cacheinfo',f'100644,{sha},{F}{f}')
def tip(*fs):
    for f in fs: put(f,git('show',f'{TIP}:{F}{f}'))
msgs=[git('log','-1','--format=%B',c) for c in git('rev-list','--reverse',f'{BASE}..{OLD}').split()]
git('reset','-q','--soft',BASE); git('read-tree',BASE)
put('pulse.css',part('pulse.css',[(1,1000)])); put('sharing.css',part('sharing.css',[(900,1460)])); put('trainingBlocks.css',part('trainingBlocks.css',[(380,420)]))
tip('TodayScreen.tsx','CardioGoalCard.tsx','FriendsActivity.tsx','TrainingBlockHomeCard.tsx','WholeParts.tsx','WholeParts.test.tsx','homeLayout.css','homeInsights.css','muscleSets.css','bodyCheckInSettings.css','calendarDay.css')
git('commit','-q','-F','-',inp=msgs[0])
tip('pulse.css'); git('commit','-q','-F','-',inp=msgs[1])
tip('trainingBlocks.css','TrainingBlockSummary.tsx','TrainingBlockYear.tsx','popupDialog.css'); git('commit','-q','-F','-',inp=msgs[2])
git('add','frontend/src'); git('commit','-q','-F','-',inp=msgs[3])
git('add','-A'); git('commit','-q','-F','-',inp=msgs[4])
print('same tree as before:',git('rev-parse','HEAD^{tree}')==git('rev-parse',TIP+'^{tree}'))

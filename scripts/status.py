"""status.py "H=new status" ... : set statuses in CHANGES.md, commit and push. pr:679 expands to an open pull request link."""
import re,subprocess,sys
p='/home/user/Relay/docs/reviews/2026-12-24-app-review/CHANGES.md'; s=open(p).read(); done=[]
for a in sys.argv[1:]:
    h,new=a.split('=',1); new=re.sub(r'pr:(\d+)',r'Pull request open: [#\1](https://github.com/ejbolts/Relay/pull/\1).',new)
    i=s.index('### '+h+'.'); j=s.index('- **Status:** ',i); e=s.find('\n\n',j); e=len(s)-1 if e<0 else e
    s=s[:j]+'- **Status:** '+new+s[e:]; done.append(h)
open(p,'w').write(s)
m='Update the status of '+', '.join(done)+'\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W'
g=['git','-C','/home/user/Relay']; subprocess.run(g+['commit','-qam',m],check=True); subprocess.run(g+['push','-q'],check=True); print('ok',done)

# stage.py file lo-hi [lo-hi...] : stages the hunks whose old start line is in a range
import subprocess,sys,re
f,*rs=sys.argv[1:]; rs=[tuple(map(int,r.split('-'))) for r in rs]
root='/home/user/wt/home-wraps'
d=subprocess.run(['git','-C',root,'diff','-U0','--',f],capture_output=True,text=True).stdout
i=d.index('@@'); head=d[:i]; hunks=[h for h in re.split(r'(?m)^(?=@@ )',d[i:]) if h]
pick=[h for h in hunks if any(a<=int(re.match(r'@@ -(\d+)',h)[1])<=b for a,b in rs)]
print(f,len(pick),'of',len(hunks))
subprocess.run(['git','-C',root,'apply','--cached','--unidiff-zero','-'],input=head+''.join(pick),text=True,check=True)

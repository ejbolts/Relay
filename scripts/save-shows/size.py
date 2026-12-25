import glob,os,re,sys
def tot(d):
    r={}
    for f in glob.glob(d+'/assets/*.js')+glob.glob(d+'/assets/*.css'):
        n=re.sub(r'-[\w-]{8}\.(js|css)$',r'.\1',os.path.basename(f)); br=f+'.br'
        r[n]=r.get(n,0)+(os.path.getsize(br) if os.path.exists(br) else os.path.getsize(f))
    return r
a,b=tot(sys.argv[1]),tot(sys.argv[2])
for k in sorted(set(a)|set(b)):
    if a.get(k,0)!=b.get(k,0) and abs(a.get(k,0)-b.get(k,0))>8: print(k,a.get(k),b.get(k),b.get(k,0)-a.get(k,0))
print('all',sum(a.values()),sum(b.values()),sum(b.values())-sum(a.values()))

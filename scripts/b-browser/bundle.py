# attribute minified bytes to source modules via sourcemap
import json,sys,os,re,collections
B64={c:i for i,c in enumerate('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/')}
def vlq(s):
    out=[];sh=0;v=0
    for c in s:
        d=B64[c];v|=(d&31)<<sh
        if d&32: sh+=5
        else:
            out.append(-(v>>1) if v&1 else v>>1);v=0;sh=0
    return out
def attribute(js):
    code=open(js,encoding='utf8').read().split('\n'); m=json.load(open(js+'.map'))
    src=0;tot=collections.Counter();pos=[]
    for ln,line in enumerate(m['mappings'].split(';')):
        col=0;segs=[]
        for s in line.split(','):
            if not s: continue
            f=vlq(s);col+=f[0]
            if len(f)>1: src+=f[1];segs.append((col,src))
            else: segs.append((col,None))
        L=len(code[ln]) if ln<len(code) else 0
        for i,(c,sr) in enumerate(segs):
            e=segs[i+1][0] if i+1<len(segs) else L
            tot[m['sources'][sr] if sr is not None else '?']+=e-c
    return tot
if __name__=='__main__':
    t=attribute(sys.argv[1]);n=int(sys.argv[2]) if len(sys.argv)>2 else 40
    S=sum(t.values());print('total',S)
    g=collections.Counter()
    for k,v in t.items():
        k2=re.sub(r'.*node_modules/((@[^/]+/)?[^/]+)/.*',r'npm:\1',k);g[k2]+=v
    for k,v in g.most_common(n): print(f'{v:7d} {100*v/S:5.1f}% {k}')

import json,glob,re,sys
from PIL import Image
from collections import defaultdict
pat=sys.argv[1] if len(sys.argv)>1 else 'ct/*.json'
def lin(c): c/=255; return c/12.92 if c<=.03928 else ((c+.055)/1.055)**2.4
def L(c): return .2126*lin(c[0])+.7152*lin(c[1])+.0722*lin(c[2])
def cr(a,b):
    a,b=L(a),L(b); 
    if a<b:a,b=b,a
    return (a+.05)/(b+.05)
def col(s):
    m=re.match(r'rgba?\(([^)]+)\)',s)
    if m:
        p=[float(x) for x in re.split(r'[ ,/]+',m.group(1).strip())]; return p[:3],(p[3] if len(p)>3 else 1)
    m=re.match(r'color\(srgb ([^)]+)\)',s)
    if m:
        p=[float(x) for x in re.split(r'[ /]+',m.group(1).strip())]; return [x*255 for x in p[:3]],(p[3] if len(p)>3 else 1)
    m=re.match(r'oklab|oklch',s)
    return None,1
F=defaultdict(dict)
bad=0
for f in sorted(glob.glob(pat)):
    name=f[3:-5]; scr,mode,th=name.rsplit('-',2)
    im=Image.open(f[:-5]+'.png').convert('RGB')
    for it in json.load(open(f)):
        c,a=col(it['c'])
        if c is None: bad+=1; continue
        x,y,w,h=it['r']; pts=[]
        for i in range(9):
            for j in range(3):
                px=int(x+w*(i+.5)/9);py=int(y+h*(j+.5)/3)
                if 0<=px<im.width and 0<=py<im.height: pts.append(im.getpixel((px,py)))
        if not pts: continue
        al=a*it['o']
        rs=[]
        for p in pts:
            fg=[c[k]*al+p[k]*(1-al) for k in range(3)]; rs.append((cr(fg,p),fg,p))
        rs.sort(key=lambda r:r[0]); med=rs[len(rs)//2]; 
        large=it['fs']>=24 or (it['fs']>=18.66 and it['fw']>=700)
        need=3 if (it['k']=='icon' or large) else 4.5
        if med[0]<need:
            key=(scr,it['k'],'DIS' if it['dis'] else '',re.sub(r'\d+','#',it['p']))
            hx=lambda q:'#%02x%02x%02x'%tuple(int(round(v)) for v in q)
            F[key].setdefault((mode,th),(round(med[0],2),hx(med[1]),hx(med[2]),it['t'],it['fs'],it['fw'],it.get('only')))
print('unparsed',bad)
out=[]
for k,v in F.items():
    lo=min(x[0] for x in v.values())
    out.append((k[2]=='DIS',lo,k,v))
out.sort(key=lambda r:(r[0],r[1]))
for d,lo,k,v in out:
    lm=[t for t in v if t[0]=='light'];dm=[t for t in v if t[0]=='dark']
    w=min(v.items(),key=lambda x:x[1][0]);
    modes=f"L{len(lm)} D{len(dm)}"
    print(f"{lo:5} {'DIS ' if d else ''}{k[0]:14} {k[1]:11} {modes} worst {w[0][0]}/{w[0][1]} {w[1][1]} on {w[1][2]} {w[1][4]}px/{w[1][5]} \"{w[1][3]}\" {k[3][:110]}")

import sys, glob, re
from PIL import Image, ImageDraw
# python sheet.py out.png scale pattern... : one row per pattern, files sorted
out, scale, *pats = sys.argv[1:]; scale=float(scale)
rows=[]
for p in pats:
    fs=sorted(glob.glob(p), key=lambda f:[int(x) if x.lstrip('-').isdigit() else x for x in re.split(r'(-?\d+)',f)])
    rows.append((p,[Image.open(f).convert('RGB') for f in fs],fs))
W=0;H=0;pos=[]
for p,ims,fs in rows:
    ims=[i.resize((max(1,int(i.width*scale)),max(1,int(i.height*scale))),Image.LANCZOS) for i in ims]
    pos.append(ims); W=max(W,sum(i.width+8 for i in ims)); H+=max([i.height for i in ims] or [0])+22
s=Image.new('RGB',(W+8,H+4),(120,120,120)); d=ImageDraw.Draw(s); y=2
for (p,_,fs),ims in zip(rows,pos):
    d.text((4,y),p.split('/')[-1],fill=(255,255,0)); y+=14; x=4
    for i in ims: s.paste(i,(x,y)); x+=i.width+8
    y+=max([i.height for i in ims] or [0])+8
s.save(out); print(out,s.size)

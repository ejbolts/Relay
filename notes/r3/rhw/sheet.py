import sys
from PIL import Image, ImageDraw
# sheet.py out height img...  ('|' = new row)
out=sys.argv[1]; H=int(sys.argv[2]); rows=[[]]
for a in sys.argv[3:]:
    if a=='|': rows.append([]); continue
    rows[-1].append(a)
R=[]
for r in rows:
    ims=[]
    for p in r:
        im=Image.open(p).convert('RGB'); im=im.resize((max(1,int(im.width*H/im.height)),H)); d=ImageDraw.Draw(im); d.rectangle([0,0,len(p.split('/')[-1])*6+4,12],fill=(255,255,0)); d.text((2,0),p.split('/')[-1],fill=(0,0,0)); ims.append(im)
    W=sum(i.width+8 for i in ims); s=Image.new('RGB',(W,H),(200,0,120)); x=0
    for i in ims: s.paste(i,(x,0)); x+=i.width+8
    R.append(s)
W=max(r.width for r in R); S=Image.new('RGB',(W,sum(r.height+8 for r in R)),(90,90,90)); y=0
for r in R: S.paste(r,(0,y)); y+=r.height+8
S.save(out); print(S.size)

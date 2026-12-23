import sys
from PIL import Image
out,cols,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); ims=[Image.open(f).convert('RGB') for f in sys.argv[4:]]
ims=[i.resize((w,round(i.height*w/i.width)),Image.LANCZOS) for i in ims]
rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]
W=cols*(w+8); H=sum(max(i.height for i in r)+8 for r in rows); s=Image.new('RGB',(W,H),'#888'); y=0
for r in rows:
    x=0
    for i in r: s.paste(i,(x,y)); x+=w+8
    y+=max(i.height for i in r)+8
s.save(out)

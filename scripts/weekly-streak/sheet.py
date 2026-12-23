import sys
from PIL import Image
out, width, *files = sys.argv[1:]
ims=[Image.open(f).convert('RGB') for f in files]
ims=[i.resize((int(width), int(i.height*int(width)/i.width))) for i in ims]
cols=min(4,len(ims)); rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]
W=cols*(int(width)+12); H=sum(max(i.height for i in r)+12 for r in rows)
s=Image.new('RGB',(W,H),'#888'); y=0
for r in rows:
    x=0
    for i in r: s.paste(i,(x,y)); x+=int(width)+12
    y+=max(i.height for i in r)+12
s.save(out)

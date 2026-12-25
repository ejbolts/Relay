import sys
from PIL import Image
out,*fs=sys.argv[1:]
ims=[Image.open(f).convert('RGB') for f in fs]
h=1500
ims=[i.resize((int(i.width*min(1,h/i.height)*1),int(i.height*min(1,h/i.height)))) for i in ims]
W=sum(i.width+10 for i in ims); H=max(i.height for i in ims)
o=Image.new('RGB',(W,H),'red'); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+10
o.save(out)

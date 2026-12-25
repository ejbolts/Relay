import sys
from PIL import Image
out,h,*fs=sys.argv[1:]; h=int(h)
ims=[Image.open(f).convert('RGB') for f in fs]; ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
W=sum(i.width+12 for i in ims); s=Image.new('RGB',(W,h),'#888'); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+12
s.save(out)

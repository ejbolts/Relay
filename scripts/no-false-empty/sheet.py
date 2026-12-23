import sys
from PIL import Image
out,h,*fs=sys.argv[1:]
h=int(h); ims=[Image.open(f).convert('RGB') for f in fs]
ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
o=Image.new('RGB',(sum(i.width for i in ims)+10*(len(ims)-1),h),'red'); x=0
for i in ims: o.paste(i,(x,0)); x+=i.width+10
o.save(out)

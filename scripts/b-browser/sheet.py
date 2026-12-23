import sys
from PIL import Image
out,*fs=sys.argv[1:]
ims=[Image.open(f).convert('RGB') for f in fs]
h=900
ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
W=sum(i.width+8 for i in ims)
s=Image.new('RGB',(W,h),'white');x=0
for i in ims: s.paste(i,(x,0));x+=i.width+8
s.save(out)

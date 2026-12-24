import sys,os
from PIL import Image
out,*fs=sys.argv[1:]; fs=[f for f in fs if os.path.exists(f)]; h=900
ims=[Image.open(f).convert('RGB') for f in fs]; ims=[i.resize((int(i.width*h/i.height),h)) for i in ims]
s=Image.new('RGB',(sum(i.width+10 for i in ims),h),'white'); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+10
s.save(out); print([os.path.basename(f) for f in fs])

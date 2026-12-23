import sys
from PIL import Image
out=sys.argv[1]; h=int(sys.argv[2]); fs=sys.argv[3:]
ims=[]
for f in fs:
    im=Image.open(f).convert('RGB'); im=im.resize((int(im.width*h/im.height),h)); ims.append(im)
W=sum(i.width+8 for i in ims); s=Image.new('RGB',(W,h),(200,0,120)); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+8
s.save(out)

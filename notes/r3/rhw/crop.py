import sys
from PIL import Image, ImageDraw
# crop.py out scale y0 y1 img... ; y in css px at dpr 1.5
out=sys.argv[1]; H=int(sys.argv[2]); y0,y1=float(sys.argv[3]),float(sys.argv[4]); ims=[]
for p in sys.argv[5:]:
    im=Image.open(p).convert('RGB'); im=im.crop((0,int(y0*1.5),im.width,min(im.height,int(y1*1.5)))); im=im.resize((int(im.width*H/((y1-y0)*1.5)),int(im.height*H/((y1-y0)*1.5)))); d=ImageDraw.Draw(im); d.rectangle([0,0,230,11],fill=(255,255,0)); d.text((2,0),p.split('/')[-1],fill=(0,0,0)); ims.append(im)
W=sum(i.width+8 for i in ims); s=Image.new('RGB',(W,H),(200,0,120)); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+8
s.save(out); print(s.size)

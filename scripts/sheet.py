import sys
from PIL import Image
out,h,*files=sys.argv[1:]
h=int(h); ims=[]
for f in files:
    i=Image.open(f).convert("RGB"); ims.append(i.resize((round(i.width*h/i.height),h)))
w=sum(i.width+12 for i in ims); s=Image.new("RGB",(w,h),"#888"); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+12
s.save(out)

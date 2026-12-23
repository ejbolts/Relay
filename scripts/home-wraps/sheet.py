# sheet.py out maxheight files... : side by side at native width (scaled by given factor), top aligned
import sys
from PIL import Image
out,crop,scale,*files=sys.argv[1:]
y0,y1=[int(v) for v in crop.split('-')] ; k=float(scale)
ims=[Image.open(f).convert('RGB') for f in files]
ims=[i.crop((0,min(y0,i.height-1),i.width,min(y1,i.height))) for i in ims]
ims=[i.resize((round(i.width*k),round(i.height*k)),Image.LANCZOS) for i in ims]
w=sum(i.width+14 for i in ims); h=max(i.height for i in ims); s=Image.new('RGB',(w,h),'#c44'); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+14
s.save(out); print(s.size)

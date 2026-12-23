import sys
from PIL import Image,ImageDraw
# sheet.py out.png width file[:label] ...
out,w=sys.argv[1],int(sys.argv[2]); ims=[]
for a in sys.argv[3:]:
    f,_,l=a.partition('::'); im=Image.open(f).convert('RGB'); im=im.resize((w,round(im.height*w/im.width))); ims.append((im,l or f.split('/')[-1]))
h=max(i.height for i,_ in ims)+22; s=Image.new('RGB',((w+10)*len(ims),h),'#888'); d=ImageDraw.Draw(s)
for n,(im,l) in enumerate(ims): s.paste(im,(n*(w+10),22)); d.text((n*(w+10)+4,5),l,fill='#fff')
s.save(out)

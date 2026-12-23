import sys
from PIL import Image, ImageDraw
how=sys.argv[1]; import os
names=['ring','presence','notch','bubble','live']
s=Image.new('RGB',(1500,680),'grey'); d=ImageDraw.Draw(s)
for r,g in enumerate(('old','new')):
  x=5
  for n in names:
    f=f'f/red-{how}-{n}-{g}.png'
    d.text((x,r*340+2),f'{n} {g}',fill='white')
    if not os.path.exists(f): x+=100; continue
    im=Image.open(f).convert('RGB'); k=min(320/im.height,330/im.width); im=im.resize((int(im.width*k),int(im.height*k))); s.paste(im,(x,r*340+16)); x+=im.width+8
s.save(f'z-red-{how}.png')

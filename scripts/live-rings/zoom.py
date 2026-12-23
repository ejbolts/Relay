"""zoom.py out theme-list name size times r scale: old above new, centre crop"""
import sys
from PIL import Image
out,themes,name,size,times,r,k=sys.argv[1:8]; r=int(r);k=int(k)
themes=themes.split(',');times=times.split(',')
s=Image.new('RGB',(len(times)*(2*r*k+8),len(themes)*2*(2*r*k+8)),'grey')
for a,th in enumerate(themes):
  for g,tag in enumerate(('old','new')):
    for c,t in enumerate(times):
      im=Image.open(f'f/{name}-{size}-{th}-{t}-{tag}.png').convert('RGB'); x,y=im.width//2,im.height//2
      s.paste(im.crop((x-r,y-r,x+r,y+r)).resize((2*r*k,2*r*k),Image.NEAREST),(c*(2*r*k+8),(a*2+g)*(2*r*k+8)))
s.save(out); print(s.size)

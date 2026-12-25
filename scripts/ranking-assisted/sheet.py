import sys
from PIL import Image
out, *files = sys.argv[1:]
ims=[Image.open(f).convert('RGB') for f in files]
h=max(i.height for i in ims); w=sum(i.width for i in ims)+20*(len(ims)-1)
s=Image.new('RGB',(w,h),(120,120,120)); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+20
if s.width>2000: s=s.resize((2000,int(s.height*2000/s.width)))
s.save(out)

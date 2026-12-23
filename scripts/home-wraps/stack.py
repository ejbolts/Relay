import sys
from PIL import Image
out,*f=sys.argv[1:]
ims=[Image.open(x) for x in f]
s=Image.new('RGB',(max(i.width for i in ims),sum(i.height+12 for i in ims)),'#333');y=0
for i in ims: s.paste(i,(0,y)); y+=i.height+12
s.save(out);print(s.size)

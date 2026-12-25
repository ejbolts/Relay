from PIL import Image
import sys
out,*names=sys.argv[1:]
ims=[Image.open(f"shots/{n}.png") for n in names]
ims=[m.resize((390,round(m.height*390/m.width))) for m in ims]
w=Image.new("RGB",(400*len(ims),max(m.height for m in ims)),"red")
for i,m in enumerate(ims): w.paste(m,(400*i,0))
w.save(out)

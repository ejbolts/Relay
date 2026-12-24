import sys; from PIL import Image
out,h,*files=sys.argv[1:]; h=int(h); ims=[Image.open(f).convert('RGB') for f in files]; ims=[i.resize((round(i.width*h/i.height),h)) for i in ims]
w=Image.new('RGB',(sum(i.width+10 for i in ims),h),'red'); x=0
for i in ims: w.paste(i,(x,0)); x+=i.width+10
w.save(out)

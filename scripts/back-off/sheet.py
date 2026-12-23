from PIL import Image
M='/tmp/relay-review/media/back-off/'
names=[M+f'logger-back-off-{s}-{l}-390x844.png' for s in ('start','top-set-ticked') for l in ('before','after')]+[M+'logger-back-off-top-set-ticked-after-dark-390x844.png','/tmp/relay-review/back-off/sweep-after-320x844.png']
ims=[Image.open(n).convert('RGB') for n in names]
H=1000; ims=[i.resize((round(i.width*H/i.height),H)) for i in ims]
W=sum(i.width+12 for i in ims); s=Image.new('RGB',(W,H),'white'); x=0
for i in ims: s.paste(i,(x,0)); x+=i.width+12
s.save('sheet.png')

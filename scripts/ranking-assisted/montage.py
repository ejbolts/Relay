from PIL import Image
def row(files,crop=None):
    ims=[Image.open(f).convert('RGB') for f in files]
    if crop: ims=[i.crop((0,0,i.width,min(i.height,crop))) for i in ims]
    h=max(i.height for i in ims); s=Image.new('RGB',(sum(i.width+20 for i in ims),h),(120,120,120)); x=0
    for i in ims: s.paste(i,(x,0)); x+=i.width+20
    return s
rows=[row([f'shots/ranking-lb-{w}.png' for w in (320,360,390)]+[f'shots/picker-lb-{w}.png' for w in (320,360)],1500),row([f'shots/versus-lb-{w}.png' for w in (320,360,390)]+[f'shots/versus-lbpu-{w}.png' for w in (320,360)])]
s=Image.new('RGB',(max(r.width for r in rows),sum(r.height+20 for r in rows))); y=0
for r in rows: s.paste(r,(0,y)); y+=r.height+20
s.thumbnail((2000,2600)); s.save('s4.png'); print(s.size)

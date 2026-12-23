import sys
from PIL import Image
M="/tmp/relay-review/media/faster-awards/"; suffix=sys.argv[1]; what=["home-unlock-popup","profile-collection-borders","profile-collection-badges","training-delete-checking","training-delete-warning"]
rows=[[Image.open(f"{M}{w}-{s}-{suffix}.png").convert("RGB") for w in what] for s in ("before","after") if __import__("os").path.exists(f"{M}{what[-1]}-{s}-{suffix}.png")]
W=360; rows=[[i.resize((W,i.height*W//i.width)) for i in r] for r in rows]; h=rows[0][0].height
S=Image.new("RGB",(W*5+40,h*len(rows)+10*len(rows)),"red")
for y,r in enumerate(rows):
    for x,i in enumerate(r): S.paste(i,(x*(W+10),y*(h+10)))
S.save(f"/tmp/relay-review/faster-awards/sheet-{suffix}.png")

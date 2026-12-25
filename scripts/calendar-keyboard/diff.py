import sys,json,glob
from PIL import Image, ImageChops
n=bad=0
for l in sorted(glob.glob('px/list-*.json')):
    for b,a in json.load(open(l)):
        n+=1
        if not a: print('missing',b); bad+=1; continue
        B,A=Image.open(b).convert('RGB'),Image.open(a).convert('RGB')
        if B.size!=A.size: print('size',b,B.size,A.size); bad+=1; continue
        d=ImageChops.difference(B,A).getbbox()
        if d: bad+=1; print('differs',b,d)
print(n,'pairs,',bad,'differ')

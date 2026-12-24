import json,sys,re,numpy as np
from PIL import Image
lin=lambda v: np.where(v<=.03928,v/12.92,((v+.055)/1.055)**2.4)
def lum(a): a=lin(np.asarray(a,float)/255); return a[...,0]*.2126+a[...,1]*.7152+a[...,2]*.0722
NAME=[(255,255,255),(249,168,212),(165,243,252),(253,230,138),(196,181,253),(134,239,172)]
for f in sys.argv[1:]:
    for d in json.load(open(f)):
        row=[]
        for t in d['texts']:
            nums=[float(x) for x in re.findall(r'[\d.]+',t['color'])]; c=np.array(nums[:3]); worst=(99,None); big=t['px']>=24
            x,y,w,h=[int(round(v)) for v in t['rect']]
            for s in d['shots']:
                im=np.asarray(Image.open(s).convert('RGB'),float)[max(y,0):y+h,max(x,0):x+w]
                if 'name' in t['name'] and nums[-1]==0: L=min(lum(np.array(n)) for n in NAME); bg=lum(im); 
                else: fg=im*(1-t['opacity'])+c*t['opacity']; bg=lum(im); L=lum(fg)
                r=((np.maximum(L,bg)+.05)/(np.minimum(L,bg)+.05)).min()
                if r<worst[0]: worst=(float(r),s.split('-')[-1][:-4])
            row.append(f"{t['name'].split()[-1]} {worst[0]:.2f}@{worst[1]}")
        print(f.split('/')[-1][:-5],d['size'],' | '.join(row))

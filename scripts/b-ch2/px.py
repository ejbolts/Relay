# Drawn size of the presence dot's coloured core and outer ring, in CSS px (3x shots)
from PIL import Image
import sys
for tag in ('old','new'):
    im=Image.open(f'shots/rd-dot-390-dark-r0-t0-{tag}.png').convert('RGB'); w,h=im.size
    acc=[(x,y) for x in range(w) for y in range(h) if im.getpixel((x,y))==(44,117,212) or (abs(im.getpixel((x,y))[0]-44)<6 and abs(im.getpixel((x,y))[1]-117)<8 and abs(im.getpixel((x,y))[2]-210)<10)]
    # the dot is the blob nearest the middle
    cx,cy=w/2,h/2
    near=[p for p in acc if abs(p[0]-cx)<30 and abs(p[1]-cy)<30]
    xs=[p[0] for p in near]; ys=[p[1] for p in near]
    print(tag,im.size,'core',(max(xs)-min(xs)+1)/3,(max(ys)-min(ys)+1)/3,'centre',((max(xs)+min(xs))/2/3,(max(ys)+min(ys))/2/3))

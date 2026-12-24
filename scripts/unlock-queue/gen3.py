import math,sys
# gen2.py r rad a base late_r late_rad late_a
r,rad,a,base,lr,lrad,la=map(float,sys.argv[1:8])
rgb=lambda c:' '.join(str(int(c[i:i+2],16)) for i in (1,3,5))
def blob(c,ang,r,rad,a):
    x=50+100*r/50*math.sin(math.radians(ang)); y=50-100*r/50*math.cos(math.radians(ang))
    q=rgb(c); f=lambda n:f'{n:.1f}'.rstrip('0').rstrip('.')
    stops=[(0,1),(25,.86),(50,.5),(75,.15),(100,0)]
    s=',\n      '.join((f'rgb({q} / {round(a*v*100)}%)' if v else 'transparent')+(f' {p}%' if 0<p<100 else '') for p,v in stops)
    return f'    radial-gradient(\n      circle {f(rad)}rem at {f(x)}% {f(y)}%,\n      {s}\n    )'
A=[('#ff78c2',0),('#66e2ff',72),('#ffd34d',144),('#a583ff',216),('#55e58c',288)]
B=[('#6a91ff',30),('#ff7893',150),('#48e2be',270)]
w=rgb('#cdbede')
b=f'    radial-gradient(\n      circle 24rem,\n      rgb({w} / {round(base*100)}%),\n      rgb({w} / {round(base*.87*100)}%) 40%,\n      rgb({w} / {round(base*.35*100)}%) 72%,\n      transparent\n    )'
print('html .unlock-sky .unlock-aurora{background:\n'+',\n'.join([blob(c,t,r,rad,a) for c,t in A]+[b])+';}')
print('html .unlock-sky .unlock-aurora-late{background:\n'+',\n'.join(blob(c,t,lr,lrad,la) for c,t in B)+';}')

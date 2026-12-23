import math,sys
def blob(c,ang,r,rad,a=1.0):
    x=r*math.sin(math.radians(ang)); y=-r*math.cos(math.radians(ang))
    rgb=' '.join(str(int(c[i:i+2],16)) for i in (1,3,5))
    stops=[(0,1),(28,.8),(52,.44),(76,.13),(100,0)]
    s=', '.join(f'rgb({rgb} / {round(a*v*100)}%) {p}%' if p else f'rgb({rgb} / {round(a*v*100)}%)' for p,v in stops)
    return f'    radial-gradient(circle {rad}rem at calc(50% + {x:.1f}rem) calc(50% + {y:.1f}rem), {s})'
A=[('#fb93cb',0),('#8be9fa',72),('#fddc74',144),('#b79df9',216),('#74ea9f',288)]
B=[('#86a6ff',30),('#ff93a8',150),('#6fe6cb',270)]
base='    radial-gradient(circle 20rem, rgb(205 190 222 / 62%), rgb(205 190 222 / 54%) 45%, rgb(205 190 222 / 18%) 75%, rgb(205 190 222 / 0%))'
print(""".unlock-aurora{position:absolute;top:36%%;left:50%%;width:50rem;height:50rem;margin:-25rem 0 0 -25rem;background:
%s;
opacity:.4;animation:unlock-spin 12s linear infinite}
.unlock-aurora-late{background:
%s;
opacity:.3;animation:unlock-spin 9s linear infinite reverse, unlock-aurora 3s ease-in-out infinite alternate}
@keyframes unlock-spin{to{rotate:360deg}}
@keyframes unlock-aurora{from{opacity:0}}
""" % (',\n'.join([blob(c,a,10,14.5,.9) for c,a in A]+[base]), ',\n'.join(blob(c,a,10,14.5,.95) for c,a in B)))

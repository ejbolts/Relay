"""Base above, new below, one column per moment: sheet.py out.png size theme name[,name] [scale]"""
import sys, glob, os, re
from PIL import Image, ImageDraw
out, size, theme, names = sys.argv[1:5]
zoom = float(sys.argv[5]) if len(sys.argv) > 5 else 1.0
rows = []
for name in names.split(','):
    ts = sorted({int(re.search(r'-(\d+)-old\.png$', f)[1]) for f in glob.glob(f'f/{name}-{size}-{theme}-*-old.png')})
    for tag in ('old', 'new'):
        rows.append((f'{name} {tag}', [(t, f'f/{name}-{size}-{theme}-{t}-{tag}.png') for t in ts]))
cells = [[Image.open(f).convert('RGB') if os.path.exists(f) else Image.new('RGB', (60, 60), 'red') for _, f in r] for _, r in rows]
cells = [[c.resize((int(c.width * zoom), int(c.height * zoom)), Image.LANCZOS) for c in r] for r in cells]
w = max(sum(c.width + 6 for c in r) for r in cells) + 110
h = sum(max(c.height for c in r) + 20 for r in cells)
s = Image.new('RGB', (w, h), (120, 120, 120)); d = ImageDraw.Draw(s); y = 0
for (label, r), cs in zip(rows, cells):
    d.text((4, y + 20), label, fill='white'); x = 110
    for (t, _), c in zip(r, cs):
        d.text((x, y + 2), f'{t} ms', fill='white'); s.paste(c, (x, y + 16)); x += c.width + 6
    y += max(c.height for c in cs) + 20
s.save(out); print(out, s.size)

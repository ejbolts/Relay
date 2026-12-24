#!/usr/bin/env python3
"""pr.py <change> <branch> <title>: fill in /tmp/relay-review/pr/<change>.md, push its pictures, push the branch, open the PR.
Placeholders: {{img:/abs/file.png|alt}} (table picture, 250 px), {{wide:/abs/file.png|alt}} (420 px), {{gif:/abs/file.gif|alt}}, {{plan:anchor|label}}.
Add --dry to only write <change>.body.md (still pushes pictures)."""
import os, re, subprocess, sys, shutil
R = '/tmp/relay-review'; change, branch, title = sys.argv[1:4]; dry = '--dry' in sys.argv
src = open(f'{R}/pr/{change}.md').read()
out = f'{R}/pr/media-{change}'; shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
found = re.findall(r'\{\{(img|wide|gif):([^|}]+)\|([^}]*)\}\}', src)
files, names = [], {}
pngs = sorted({p for k, p, _ in found if k != 'gif'})
if pngs:
    subprocess.run(['/home/user/Relay/.venv/bin/python', f'{R}/shrink.py', out, *pngs], check=True, stdout=subprocess.DEVNULL)
for k, p, _ in found:
    b = os.path.basename(p)
    if k == 'gif': shutil.copy(p, out)
    else:
        b = os.path.splitext(b)[0] + '.jpg'
    names[p] = b
for b in sorted(set(names.values())):
    assert os.path.exists(f'{out}/{b}'), b
    files.append(f'{out}/{b}')
urls = {}
if files:
    r = subprocess.run([f'{R}/push-media.sh', change, *files], check=True, capture_output=True, text=True).stdout.split()
    urls = {os.path.basename(u): u for u in r}
sha = subprocess.check_output(['git', '-C', '/home/user/Relay', 'rev-parse', 'origin/feature/stoic-hamilton-f897y8'], text=True).strip()
def pic(m):
    k, p, alt = m.groups(); u = urls[names[p]]
    return f'![{alt}]({u})' if k == 'gif' else f'<img width="{250 if k == "img" else 420}" alt="{alt.replace(chr(34), chr(38) + 'quot;')}" src="{u}">'
body = re.sub(r'\{\{(img|wide|gif):([^|}]+)\|([^}]*)\}\}', pic, src)
_h = open('/home/user/Relay/docs/reviews/2026-12-24-app-review/CHANGES.md').read()
_s = lambda h: re.sub(r'[^\w\- ]', '', h.lower()).replace(' ', '-')
_k = {x.split('.')[0].lower(): _s(x) for x in re.findall(r'^### (.+)$', _h, re.M)}
body = re.sub(r'\{\{plan:(\w+)[^|}]*\|', lambda m: '{{plan:' + _k[m[1].lower()] + '|', body)
body = re.sub(r'\{\{plan:([^|}]+)\|([^}]+)\}\}', lambda m: f'[{m[2]}](https://github.com/ejbolts/Relay/blob/{sha}/docs/reviews/2026-12-24-app-review/CHANGES.md#{m[1]})', body)
assert '{{' not in body
path = f'{R}/pr/{change}.body.md'; open(path, 'w').write(body)
anchor = re.findall(r'CHANGES\.md#([\w-]+)\)', body)
heads = open('/home/user/Relay/docs/reviews/2026-12-24-app-review/CHANGES.md').read()
slug = lambda h: re.sub(r'[^\w\- ]', '', h.lower()).replace(' ', '-')
known = {slug(h) for h in re.findall(r'^#+ (.+)$', heads, re.M)}
assert all(a in known for a in anchor), (anchor, 'unknown anchor')
if dry: print(path); sys.exit()
subprocess.run(['git', 'push', '-u', '-q', 'origin', branch], check=True, cwd='/home/user/Relay')
import pictures
clean = f'{R}/pr/{change}.text.md'; open(clean, 'w').write(pictures.text(change, path))
opened = subprocess.run([f'{R}/open-pr.sh', branch, title, clean], check=True, capture_output=True, text=True).stdout.strip()
print(opened); number = opened.split()[0]
if files: pictures.page(change, path, title, number)
sys.exit(1 if pictures.check(number, change if files else '-') else 0)

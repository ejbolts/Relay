"""Pictures for a pull request, without images or links in its text (they arrive broken from this machine).

pictures.py page <change> <body.md> <title> [number]  push app-review-2026-12-24/<change>/README.md to pr-media: the full text with its pictures
pictures.py text <change> <body.md>                    print the pull request text: no pictures, no links, and where the page is
pictures.py check <number> <change>                    read both back the way GitHub renders them
"""
import json, os, re, subprocess, sys
R = '/tmp/relay-review'; ROOT = 'app-review-2026-12-24'
RAW = r'https://raw\.githubusercontent\.com/ejbolts/Relay/[0-9a-f]{40}/' + ROOT + r'/[\w-]+/'
IMG = re.compile(r'<img [^>]*>|!\[[^\]]*\]\([^)]*\)')

def page(change, body, title, number=None):
    s = re.sub(RAW, '', open(body).read())
    head = f'# {title}\n\n' + (f'Pictures for [#{number}](https://github.com/ejbolts/Relay/pull/{number}), with its full text.\n\n' if number else '')
    d = f'{R}/pr/page-{change}'; os.makedirs(d, exist_ok=True)
    open(f'{d}/README.md', 'w').write(head + s)
    print(subprocess.run([f'{R}/push-media.sh', change, f'{d}/README.md'], check=True, capture_output=True, text=True).stdout.strip())

def text(change, body):
    s = open(body).read(); n = len(IMG.findall(s))
    s = re.sub(r"\[([A-Z]\d+) in the review's change list\]\([^)]*\)", r"\1 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678)", s)
    if n:
        blocks = s.split('\n\n'); keep = []; dropped = False
        for b in blocks:
            if IMG.search(b): dropped = True; continue
            if dropped and re.fullmatch(r'_[^_]*_', b.strip()): continue   # the caption of a recording
            dropped = False; keep.append(b)
        where = f'{n} {"picture is" if n == 1 else "pictures are"} on the `pr-media` branch: open the folder `{ROOT}/{change}`, which shows them with this text.'
        i = next((k for k, b in enumerate(keep) if b.strip() == '## Pictures'), None)
        if i is None:
            i = next(k for k, b in enumerate(keep) if b.startswith('## How it was checked')); keep.insert(i, '## Pictures')
        keep.insert(i + 1, where); s = '\n\n'.join(keep)
        s = re.sub(r'<details>\s*<summary>[^\n]*</summary>\s*</details>\s*', '', s)   # a fold-out that held only pictures
        s = re.sub(r'\n## [^\n]+\n+(?=## )', '\n', s)   # and a heading
    left = re.findall(r'<img|!\[|\]\(|https?://\S+', s)
    assert not left, left
    return s

def api(path, accept='application/vnd.github+json', jq='.'):
    return subprocess.run(['gh', 'api', '-H', f'Accept: {accept}', path, '--jq', jq] if jq else ['gh', 'api', '-H', f'Accept: {accept}', path], check=True, capture_output=True, text=True).stdout

def check(number, change):
    h = api(f'repos/ejbolts/Relay/pulls/{number}', 'application/vnd.github.full+json', '.body_html')
    bad = len(re.findall(r'&lt;img|<code[^>]*>https?:|\]\(', h))
    out = [f'#{number}: broken tags or links {bad}']
    if change != '-':
        g = api(f'repos/ejbolts/Relay/readme/{ROOT}/{change}?ref=pr-media', 'application/vnd.github.html', None)
        src = re.findall(r'<img[^>]* src="([^"]+)"', g); have = set(api(f'repos/ejbolts/Relay/contents/{ROOT}/{change}?ref=pr-media', jq='.[].name').split())
        miss = [s for s in src if os.path.basename(s.split('?')[0]) not in have]
        out.append(f'page shows {len(src)} pictures, missing files {len(miss)}, escaped {g.count("&lt;img")}')
    print(' | '.join(out)); return bad

if __name__ == '__main__':
    c, a = sys.argv[1], sys.argv[2:]
    if c == 'page': page(*a)
    elif c == 'text': print(text(*a))
    elif c == 'check': sys.exit(1 if check(*a) else 0)

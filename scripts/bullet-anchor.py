"""bullet-anchor.py <branch or commit> "**Bullet name:**" [branches…]
Finds places for a release bullet (release.json and RELEASE-NOTES.md together) where it merges with every open pull request and the named
branches. Changes nothing (note-anchor.py works in a worktree; this one doesn't). Writes the first find as a patch: /tmp/relay-review/r3/merge-edits/bullet.patch"""
import sys, importlib.util
sp = importlib.util.spec_from_file_location('mo', '/tmp/relay-review/merge-order.py'); mo = importlib.util.module_from_spec(sp); sp.loader.exec_module(mo)
ref, name, more = sys.argv[1], sys.argv[2], sys.argv[3:]
F = (('frontend/release.json', '    "'), ('docs/RELEASE-NOTES.md', '- '))
rev = lambda r: (mo.git('rev-parse', '-q', '--verify', f'origin/{r}', ok=(0, 1))[1] or mo.git('rev-parse', r)).strip()
head = rev(ref); top = mo.tree_of(head)
others = {f"#{p['n']}": p['sha'] for p in mo.open_pulls() if p['ref'] != ref} | {b: rev(b) for b in more}
print('now meets:', [n for n, s in others.items() if {p for p, _ in F} & set(mo.merge(head, s)[1])])
text = {p: mo.show(top, p).split('\n') for p, _ in F}
def moved(after):
    out = {}
    for p, pre in F:
        L = list(text[p]); i = next(k for k, l in enumerate(L) if l.startswith(pre + name)); line = L.pop(i)
        j = next((k for k, l in enumerate(L) if l.startswith(pre + after)), None)
        if j is None or (p.endswith('.json') and not L[j].endswith(',')) or (p.endswith('.json') and not line.endswith(',')): return None
        L.insert(j + 1, line); out[p] = '\n'.join(L)
    return out
names = [l[2:].split(':**')[0] + ':**' for l in text[F[1][0]] if l.startswith('- **')][:90]
found = 0
for a in names:
    if a == name or not (new := moved(a)): continue
    tree = mo.with_files(top, new); c = mo.commit(tree, head)
    if any({p for p, _ in F} & set(mo.merge(c, s)[1]) for s in others.values()): continue
    print('FREE after', a)
    if not found: open('/tmp/relay-review/r3/merge-edits/bullet.patch', 'w').write(mo.git('diff', top, tree))
    found += 1
    if found == 4: break

"""parity-anchor.py <branch or commit> <start of the line, e.g. "- **Unchanged workouts"> [branches…]
Finds places in mobile/PARITY.md for that line where it merges with every open pull request (and the named branches). Changes nothing."""
import sys, importlib.util
sp = importlib.util.spec_from_file_location('mo', '/tmp/relay-review/merge-order.py'); mo = importlib.util.module_from_spec(sp); sp.loader.exec_module(mo)
ref, start, more = sys.argv[1], sys.argv[2], sys.argv[3:]
P = 'mobile/PARITY.md'
rev = lambda r: (mo.git('rev-parse', '-q', '--verify', f'origin/{r}', ok=(0, 1))[1] or mo.git('rev-parse', r)).strip()
head = rev(ref)
others = {f"#{p['n']}": p['sha'] for p in mo.open_pulls() if p['ref'] != ref} | {b: rev(b) for b in more}
L = mo.show(mo.tree_of(head), P).split('\n')
i = next(k for k, l in enumerate(L) if l.startswith(start)); line = L.pop(i)
free = 0
for j in range(len(L) - 1, 0, -1):                      # from the end of the file up: new lines gather at the top
    if not L[j].startswith('- **'):
        continue
    tree = mo.with_files(mo.tree_of(head), {P: '\n'.join(L[:j + 1] + [line] + L[j + 1:])})
    c = mo.commit(tree, head)
    bad = [n for n, s in others.items() if P in mo.merge(c, s)[1]]
    if not bad:
        free += 1
        print('FREE after:', L[j][:90])
        if free == 4:
            break

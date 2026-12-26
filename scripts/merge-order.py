#!/usr/bin/env python3
"""merge-order.py: which order of the open pull requests merges into develop without a conflict?

    python3 merge-order.py                    fetch, find an order, try it as merge commits and as squashes
    python3 merge-order.py --order 677,679,…  try this order instead of looking for one
    python3 merge-order.py feature/x feature/y   also take these branches (no pull request yet; pushed or local)
    --no-fetch     use what is here already        --only merge|squash    one way only
    --pairs        also list every pair of pull requests that conflicts
    --skip 678     leave numbers out               --last 678             numbers that go last (default 678)
    --edit 705=DIR/fix.patch   try a small edit on top of a branch (repeatable); nothing is written to the branch
    --shuffle 5    also try 5 orders drawn at random (each after what it needs), for conflicts only
    --tree FILE    write the tree id of the result there

Nothing is touched: no branch, no worktree, no index. New objects go to a folder of their own (OBJ).
"Conflict" is what `git merge-tree` says, the same merge GitHub does. After a conflict the script goes on with
both sides' lines kept, so that later steps can still be tried; those steps are marked "after a conflict".
After a conflict among squashes it goes on with the result of the merge commits instead.
Every result also goes through the checks for "no conflict, but broken" (function `guards`).
"""
import argparse, ast, json, os, random, re, subprocess, sys, tempfile
from functools import lru_cache

REPO = '/home/user/Relay'
OBJ = '/tmp/relay-review/r3/merge-objects'
RUFF = f'{REPO}/.venv/bin/ruff'
ESBUILD = f'{REPO}/frontend/node_modules/esbuild'
os.makedirs(f'{OBJ}/info', exist_ok=True)
os.makedirs(f'{OBJ}/pack', exist_ok=True)
ENV = {**os.environ, 'GIT_OBJECT_DIRECTORY': OBJ, 'GIT_ALTERNATE_OBJECT_DIRECTORIES': f'{REPO}/.git/objects',
       'GIT_AUTHOR_NAME': 'try', 'GIT_AUTHOR_EMAIL': 'try@localhost', 'GIT_COMMITTER_NAME': 'try',
       'GIT_COMMITTER_EMAIL': 'try@localhost', 'GIT_AUTHOR_DATE': '1766000000 +0000', 'GIT_COMMITTER_DATE': '1766000000 +0000'}


def git(*a, ok=(0,), env=None, stdin=None):
    r = subprocess.run(['git', '-C', REPO, *a], capture_output=True, env=env or ENV, input=stdin)
    if r.returncode not in ok:
        sys.exit(f"git {' '.join(a)[:200]}\n{r.stderr.decode()[-800:]}")
    return r.stdout.decode('utf-8', 'replace') if ok == (0,) else (r.returncode, r.stdout.decode('utf-8', 'replace'))


# Which pull requests -----------------------------------------------------------------------------

def open_pulls():
    r = subprocess.run(['gh', 'api', '--paginate', 'repos/ejbolts/Relay/pulls?state=open&per_page=100', '--jq',
                        '.[]|{n:.number,ref:.head.ref,sha:.head.sha,base:.base.ref,body:(.body//"")}'],
                       capture_output=True, text=True)
    if r.returncode:
        sys.exit('gh: ' + r.stderr)
    return sorted((json.loads(l) for l in r.stdout.splitlines()), key=lambda p: p['n'])


def needs_from_text(body):
    """The numbers in the "Merge #x first" sentences (bold or not) of a description."""
    found = set()
    for m in re.finditer(r'\bMerge ((?:#\d+(?:,| and| and then|, and)? ?)+)first', body):
        found |= {int(x) for x in re.findall(r'#(\d+)', m[1])}
    for m in re.finditer(r'#(\d+) goes before', body):
        found.add(int(m[1]))
    return found


# Merging -----------------------------------------------------------------------------------------

@lru_cache(None)
def merge(ours, theirs):
    """(tree, [conflicting files], messages). The tree has conflict markers where there is a conflict."""
    code, out = git('merge-tree', '--write-tree', '--name-only', '--messages', '-z', ours, theirs, ok=(0, 1))
    head, _, rest = out.partition('\0\0')
    parts = head.split('\0')
    return parts[0], (sorted(set(parts[1:]) - {''}) if code else []), rest


def commit(tree, *parents):
    return git('commit-tree', tree, *[x for p in parents for x in ('-p', p)], '-m', 'try').strip()


def with_files(tree, files):
    """tree with some files replaced: {path: text}."""
    if not files:
        return tree
    with tempfile.TemporaryDirectory() as d:
        env = {**ENV, 'GIT_INDEX_FILE': f'{d}/index'}
        git('read-tree', tree, env=env)
        for path, text in files.items():
            blob = git('hash-object', '-w', '--stdin', stdin=text.encode()).strip()
            git('update-index', '--add', '--cacheinfo', f'100644,{blob},{path}', env=env)
        return git('write-tree', env=env).strip()


def with_patch(head, patch):
    with tempfile.TemporaryDirectory() as d:
        env = {**ENV, 'GIT_INDEX_FILE': f'{d}/index'}
        git('read-tree', head, env=env)
        git('apply', '--cached', '--recount', os.path.abspath(patch), env=env)
        return commit(git('write-tree', env=env).strip(), head)


MARKED = re.compile(r'^<<<<<<< [^\n]*\n(.*?)^=======\n(.*?)^>>>>>>> [^\n]*\n', re.S | re.M)


def keep_both(tree, files):
    out = {}
    for f in files:
        text = show(tree, f)
        if text is not None:
            text = re.sub(r'^\|\|\|\|\|\|\| .*?(?=^=======$)', '', text, flags=re.S | re.M)
            out[f] = MARKED.sub(lambda m: m[1] + m[2], text)
    return with_files(tree, out)


READER = None


@lru_cache(8000)
def blob(sha):
    """One reading process for all files: starting git anew for each is what makes this slow."""
    global READER
    READER = READER or subprocess.Popen(['git', '-C', REPO, 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, env=ENV)
    READER.stdin.write(sha.encode() + b'\n')
    READER.stdin.flush()
    size = int(READER.stdout.readline().split()[2])
    data = READER.stdout.read(size + 1)[:size]
    return data.decode('utf-8', 'replace').replace('\r\n', '\n')


@lru_cache(300)
def listing(tree):
    out = {}
    for line in git('ls-tree', '-r', '-z', tree).split('\0'):
        if line:
            meta, path = line.split('\t', 1)
            out[path] = meta.split()[2]
    return out


def show(tree, path):
    sha = listing(tree).get(path)
    return blob(sha) if sha else None


# No conflict, but broken -------------------------------------------------------------------------

def double(pairs):
    seen = {}
    for k, v in pairs:
        if k in seen:
            raise ValueError(f'the key "{k}" twice')
        seen[k] = v
    return seen


@lru_cache(None)
def ruff(sha):
    r = subprocess.run([RUFF, 'check', '--isolated', '--select', 'F811,F821,F601,F823', '--output-format', 'json',
                        '--stdin-filename', 'x.py', '-'], input=blob(sha), capture_output=True, text=True)
    return [f"{x['code']} {x['message']}" for x in json.loads(r.stdout or '[]')]


@lru_cache(None)
def esbuild(sha, path):
    js = ("const e=require(process.argv[1]);let s='';process.stdin.on('data',d=>s+=d).on('end',()=>e.transform(s,"
          "{loader:process.argv[2],jsx:'automatic',logLevel:'silent'}).then(r=>console.log(r.warnings.map(w=>w.text).join('\\n')),"
          "x=>console.log(x.errors.map(w=>w.text+' (line '+(w.location||{}).line+')').join('\\n'))).then(()=>process.exit(0)))")
    kind = {'ts': 'ts', 'tsx': 'tsx', 'css': 'css', 'js': 'js', 'mjs': 'js', 'jsx': 'jsx'}[path.rsplit('.', 1)[1]]
    r = subprocess.run(['node', '-e', js, ESBUILD, kind], input=blob(sha), capture_output=True, text=True)
    return [x for x in r.stdout.splitlines() if x.strip()] + ([r.stderr[-300:]] if r.returncode else [])


SIZE = 4


@lru_cache(2000)
def runs(sha):
    """Every stretch of SIZE lines with something in it, and how often it is there."""
    lines = [l.strip() for l in blob(sha).split('\n')]
    lines = [l for l in lines if len(l) > 3]
    n = {}
    for i in range(len(lines) - SIZE + 1):
        k = '\n'.join(lines[i:i + SIZE])
        n[k] = n.get(k, 0) + 1
    return n


def named(sha):
    """Functions and classes per scope of a Python file, and how often each is there."""
    n = {}
    def walk(node, where):
        for c in ast.iter_child_nodes(node):
            if isinstance(c, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                if not c.decorator_list or c.name.startswith('test'):
                    n[where + c.name] = n.get(where + c.name, 0) + 1
                walk(c, where + c.name + '.')
    walk(ast.parse(blob(sha)), '')
    return n


@lru_cache(None)
def async_saves(sha):
    found = []
    try:
        whole = ast.parse(blob(sha))
    except SyntaxError:
        return []                                    # a conflict before this step; reported there
    for f in ast.walk(whole):
        if isinstance(f, ast.AsyncFunctionDef):
            todo = list(f.body)
            while todo:
                node = todo.pop()
                if isinstance(node, ast.Attribute) and node.attr in ('commit', 'flush'):
                    found.append(f.name)
                if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda)):
                    todo += ast.iter_child_nodes(node)
    return found


@lru_cache(None)
def own_today(sha):
    return [i for i, l in enumerate(blob(sha).splitlines(), 1) if re.search(r'\bdate(time)?\.today\(|\bdatetime\.now\(\)', l)]


def guards(tree, ours=None, theirs=None):
    """What is wrong in the result although no line conflicted. ours/theirs: the two sides, to look only at what is new."""
    bad, now = [], listing(tree)
    a, b = listing(ours) if ours else {}, listing(theirs) if theirs else {}
    # 1. Files made of both sides.
    for path, sha in now.items():
        if not ours or sha in (a.get(path), b.get(path)) or path not in a or path not in b:
            continue
        if re.search(r'\.(png|gif|jpe?g|webp|avif|ico|lock)$', path) or path.endswith('package-lock.json'):
            continue
        for l in blob(sha).split('\n'):
            if l.startswith(('<<<<<<< ', '>>>>>>> ')):
                bad.append(f'{path}: conflict marks left')
                break
        ra, rb = runs(a[path]), runs(b[path])
        twice = [k for k, n in runs(sha).items() if n > 1 and n > max(ra.get(k, 0), rb.get(k, 0))
                 and (not path.endswith('.css') or '{' in k)]        # the same few declarations in two rules are normal
        if twice:
            bad.append(f'{path}: the same {SIZE} lines twice, first: ' + twice[0].split('\n')[0][:90])
        if path.endswith('.py'):
            try:
                na, nb = named(a[path]), named(b[path])
                bad += [f'{path}: {k} defined twice' for k, n in named(sha).items() if n > max(1, na.get(k, 0), nb.get(k, 0))]
            except SyntaxError as e:
                bad.append(f'{path}: {e}')
            old = set(ruff(a[path])) | set(ruff(b[path]))
            bad += [f'{path}: {x}' for x in ruff(sha) if x not in old]
        elif re.search(r'\.(tsx?|css|m?js|jsx)$', path):
            old = {re.sub(r' \(line.*', '', x) for x in esbuild(a[path], path) + esbuild(b[path], path)}
            bad += [f'{path}: {x}' for x in esbuild(sha, path) if re.sub(r' \(line.*', '', x) not in old]
    # 2. The announcement.
    try:
        release = json.loads(show(tree, 'frontend/release.json'), object_pairs_hook=double)
        bullets = release['changes']
        names = [re.match(r'\*\*(.*?):\*\*', x) for x in bullets]
        names = [m[1] for m in names if m]
        bad += [f'release.json: two bullets called "{x}"' for x in sorted({x for x in names if names.count(x) > 1})]
        notes = show(tree, 'docs/RELEASE-NOTES.md').split(f"\n## {release['version']}\n")[1].split('\n## ')[0]
        listed = [l[2:] for l in notes.split('\n') if l.startswith('- ')]
        if listed != bullets:
            odd = [x for x in bullets if x not in listed] + [x for x in listed if x not in bullets]
            place = next(i for i, (x, y) in enumerate(zip(bullets, listed)) if x != y) if len(bullets) == len(listed) else 0
            bad.append('release.json and RELEASE-NOTES.md: ' + (f'{len(odd)} bullets differ, first: {odd[0][:70]}' if odd else
                       f'the same bullets in another order from number {place + 1} on ({bullets[place][:28]}… / {listed[place][:28]}…)'))
    except (ValueError, KeyError, IndexError) as e:
        bad.append(f'release.json: {e}')
    # 3. Rules that one branch's test sets for everybody's code.
    app = {p: s for p, s in now.items() if re.fullmatch(r'backend/app/[^/]+\.py', p)}
    if 'backend/app/member_day.py' in now:                                       # #716, test_member_day.py
        for p, s in now.items():
            if p.startswith('backend/app/') and p.endswith('.py') and p.rsplit('/', 1)[1] not in ('member_day.py', 'app_notices.py'):
                bad += [f'{p}:{i}: date.today(), #716 wants member_today()' for i in own_today(s)]
    if 'backend/tests/test_imports_do_not_block.py' in now:                      # #691
        bad += [f'{p}: {f} saves on the event loop (#691 forbids it)' for p, s in app.items() for f in async_saves(s)]
    checks = show(tree, '.github/scripts/select_checks.py')                      # develop, test_select_checks.py
    listed = set(re.findall(r'"([a-z_]+\.py)"', checks.split('CONTRACT_MODULES = {')[1].split('}')[0]))
    bad += [f'{p}: has routes but is not in select_checks.py' for p, s in app.items()
            if re.search(r'\bAPIRouter\b|@app\.', blob(s)) and p.rsplit('/', 1)[1] not in listed]
    sheets = re.findall(r"^import '\./([^']+\.css)';\r?$", show(tree, 'frontend/src/appStyles.ts'), re.M)     # appStyles.test.ts
    bad += [f'appStyles.ts: {x} twice' for x in sorted({x for x in sheets if sheets.count(x) > 1})]
    bad += [f'appStyles.ts: {x} does not exist' for x in sheets if f'frontend/src/{x}' not in now]
    for p, s in now.items():
        m = re.fullmatch(r'frontend/src/([^/]+\.tsx?)', p)
        if m and not re.search(r'\.test\.tsx?$', p) and m[1] != 'appStyles.ts':
            bad += [f'{p}: {x} is not in appStyles.ts' for x in re.findall(r"^import '\./([^']+\.css)';\r?$", blob(s), re.M) if x not in sheets]
    # 4. Database steps: one chain.
    step = {}
    for p, s in now.items():
        if re.fullmatch(r'backend/migrations/versions/[^/]+\.py', p):
            t = blob(s)
            r = re.search(r'^revision\b[^=\n]*= *["\']([^"\']+)', t, re.M)[1]
            if r in step:
                bad.append(f'{p}: revision {r} is there twice')
            step[r] = re.findall(r'["\']([^"\']+)["\']', re.search(r'^down_revision\b[^=\n]*= *(\([^)]*\)|.*)', t, re.M)[1])
    ends = sorted(set(step) - {d for down in step.values() for d in down})
    if len(ends) != 1:
        bad.append(f'migrations: {len(ends)} ends: {ends}')
    return bad


# Trying an order ---------------------------------------------------------------------------------

class Run:
    def __init__(self, start, pulls, way):
        self.at, self.pulls, self.way, self.steps, self.known = start, pulls, way, [], set(guards(tree_of(start)))

    def step(self, n, right=None):
        """right: the tree this step has as merge commits, for the squashes."""
        head = self.pulls[n]['sha']
        ours = tree_of(self.at)
        tree, files, _ = merge(self.at, head)
        conflict = bool(files)
        kinds = {f: [x for x in MARKED.findall(show(tree, f) or '')] for f in files}
        if conflict:
            tree = right or keep_both(tree, files)
        bad = [] if tree == right else [x for x in guards(tree, ours, tree_of(head)) if x not in self.known]
        self.known |= set(bad)
        self.at = commit(tree, self.at, *([head] if self.way == 'merge' else []))
        self.steps.append((n, files, bad, tree))
        return files, bad, kinds


@lru_cache(None)
def tree_of(c):
    return git('rev-parse', f'{c}^{{tree}}').strip()


def look_for_order(start, pulls, last):
    """Take the lowest number that merges cleanly, again and again. Only when none does: the one with the fewest files."""
    at, order, left, forced = start, [], sorted(pulls), []
    while left:
        ready = [n for n in left if not (pulls[n]['needs'] & set(left)) and (n not in last or set(left) <= set(last))]
        if not ready:
            sys.exit(f'These wait for each other: {left}')
        pick, fewest = None, None
        for n in ready:
            files = merge(at, pulls[n]['sha'])[1]
            if not files:
                pick = n
                break
            if fewest is None or len(files) < fewest[1]:
                fewest = (n, len(files))
        if pick is None:
            pick = fewest[0]
            forced.append(pick)
        tree, files, _ = merge(at, pulls[pick]['sha'])
        at = commit(keep_both(tree, files) if files else tree, at, pulls[pick]['sha'])
        order.append(pick)
        left.remove(pick)
    return order, forced


def name(n):
    return f'#{n}' if isinstance(n, int) and n < 9000 else str(n)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('branches', nargs='*')
    p.add_argument('--order'); p.add_argument('--skip', default=''); p.add_argument('--last', default='678')
    p.add_argument('--only', choices=('merge', 'squash', 'none')); p.add_argument('--no-fetch', action='store_true')
    p.add_argument('--pairs', action='store_true'); p.add_argument('--edit', action='append', default=[]); p.add_argument('--tree'); p.add_argument('--shuffle', type=int, default=0)
    p.add_argument('-v', action='store_true', help='show the lines that conflict')
    o = p.parse_args()
    numbers = lambda s: [int(x) for x in re.findall(r'\d+', s)]
    listed = open_pulls()
    if not o.no_fetch:
        subprocess.run(['git', '-C', REPO, 'fetch', '-q', 'origin'], check=True)
    pulls, names = {}, {}
    for q in listed:
        if q['n'] in numbers(o.skip):
            continue
        if q['base'] != 'develop':
            print(f"#{q['n']} goes into {q['base']}, not develop: left out")
            continue
        # LOCAL=1: commits of a local branch that are not pushed yet count too (only when they build on origin's).
        side = 'refs/heads/' if os.environ.get('LOCAL') and subprocess.run(['git', '-C', REPO, 'merge-base', '--is-ancestor', f"origin/{q['ref']}", f"refs/heads/{q['ref']}"], capture_output=True).returncode == 0 else 'refs/remotes/origin/'
        here = git('rev-parse', '--verify', '-q', f"{side}{q['ref']}", ok=(0, 1))[1].strip()
        if here != q['sha']:
            print(f"#{q['n']}: GitHub has {q['sha'][:8]}, here is {here[:8] or 'nothing'}; using what is here")
        pulls[q['n']] = {'sha': here or q['sha'], 'ref': q['ref'], 'needs': needs_from_text(q['body'])}
    for i, ref in enumerate(o.branches):
        code, sha = git('rev-parse', '--verify', '-q', f'origin/{ref}^{{commit}}', ok=(0, 1, 128))
        if code:
            sha = git('rev-parse', '--verify', f'{ref}^{{commit}}')
        pulls[9001 + i] = {'sha': sha.strip(), 'ref': ref, 'needs': set()}
        print(f'{9001 + i} = {ref} (no pull request)')
    start = git('rev-parse', 'origin/develop').strip()
    # A branch that holds another one's commits goes after it, whatever the text says.
    own = {n: set(git('rev-list', q['sha'], f'^{start}').split()) for n, q in pulls.items()}
    for n, q in pulls.items():
        holds = {m for m in pulls if m != n and pulls[m]['sha'] in own[n]}
        unsaid = {m for m in holds - q['needs'] if not any(m in own_needs(pulls, k) for k in q['needs'])}
        if unsaid and q['needs'] is not None and n < 9000:
            print(f"#{n} holds {', '.join(map(name, sorted(unsaid)))}: the description does not say so")
        part = {m for m in pulls if m != n and m not in holds and own[m] & own[n] and pulls[n]['sha'] not in own[m]
                and not any(m in own_needs(pulls, k) or k in own_needs(pulls, m) for k in holds)}
        for m in part & q['needs']:
            print(f"#{n} holds an older state of #{m} ({len(own[m] - own[n])} commits behind)")
        q['needs'] = {m for m in q['needs'] if m in pulls} | holds
    for spec in o.edit:
        n, patch = spec.split('=', 1)
        pulls[int(n)]['sha'] = with_patch(pulls[int(n)]['sha'], patch)
        print(f'#{n} with {patch}')
    print(f'develop {start[:8]}, {len(pulls)} branches')

    if o.pairs:
        print('\nPairs that conflict, whatever the order:')
        for i, m in enumerate(sorted(pulls)):
            for n in sorted(pulls)[i + 1:]:
                files = merge(pulls[m]['sha'], pulls[n]['sha'])[1]
                if files:
                    print(f'  {name(m)} x {name(n)}: {", ".join(files)}')
    if o.order:
        order = numbers(o.order)
        order += [n for n in sorted(pulls) if n not in order]
        for i, n in enumerate(order):
            for m in pulls[n]['needs'] - set(order[:i]):
                print(f'! {name(n)} is before {name(m)}, which it needs')
    else:
        order, _ = look_for_order(start, pulls, numbers(o.last))
    print('\nOrder: ' + ' '.join(name(n) for n in order))
    for seed in range(o.shuffle):
        pick, at, left, drawn, hit = random.Random(seed), start, set(pulls), [], []
        while left:
            n = pick.choice(sorted(n for n in left if not pulls[n]['needs'] & left))
            tree, files, _ = merge(at, pulls[n]['sha'])
            hit += [f'{name(n)} ({", ".join(files)})'] if files else []
            at = commit(keep_both(tree, files) if files else tree, at, pulls[n]['sha'])
            left.remove(n)
            drawn.append(n)
        print(f'Drawn {seed + 1}: ' + (f'CONFLICT at {"; ".join(hit)}' if hit else 'no conflict') + f', result tree {tree_of(at)}: ' + ' '.join(map(str, drawn)))
    right = {}
    for way in ('merge', 'squash'):
        if o.only and way != o.only:
            continue
        print(f'\n== As {"merge commits (what develop\'s history shows)" if way == "merge" else "squashes"}')
        run, spoiled = Run(start, pulls, way), False
        for n in order:
            files, bad, kinds = run.step(n, right.get(n))
            print(f"{name(n)} {pulls[n]['ref']}: " + (f"CONFLICT in {', '.join(files)}" if files else 'clean') + (' (after a conflict)' if spoiled and not files and not right else ''))
            if files and way == 'merge':
                met = [m for m in order[:order.index(n)] if merge(pulls[m]['sha'], pulls[n]['sha'])[1]]
                print('    it meets ' + (', '.join(map(name, met)) if met else 'no single branch: only several together'))
            if files and o.v:
                for f, marks in kinds.items():
                    for x, y in marks:
                        print(f'    {f}\n      ours:   ' + '\n              '.join(l[:150] for l in x.splitlines()[:12]) + '\n      theirs: ' + '\n              '.join(l[:150] for l in y.splitlines()[:12]))
            for x in bad:
                print(f'    BROKEN {x}')
            spoiled |= bool(files)
        c = [n for n, f, *_ in run.steps if f]; g = [n for n, _, b, _ in run.steps if b]
        if way == 'merge':
            right = {n: t for n, _, _, t in run.steps}
        print(f"-> {len(c)} conflicts{': ' + ' '.join(map(name, c)) if c else ''}; {len(g)} steps with something broken{': ' + ' '.join(map(name, g)) if g else ''}; result tree {tree_of(run.at)}")
        if way == 'merge' and o.tree:
            open(o.tree, 'w').write(tree_of(run.at) + '\n')


def own_needs(pulls, n, seen=()):
    out = set()
    for m in pulls.get(n, {}).get('needs') or ():
        if m not in seen and m in pulls:
            out |= {m} | own_needs(pulls, m, (*seen, n))
    return out


if __name__ == '__main__':
    main()

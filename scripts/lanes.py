"""Lend the two timing cores to other work while nobody is timing; take them back when a timing run starts.
Only moves this sandbox's own node, python and browser processes between cores. Stop it with its pid (lanes.pid)."""
import os, sys, time
sys.path.insert(0, '/home/user/Relay/measure/server')
import lock
ALL, WORK, TIMING = {0, 1, 2, 3}, {2, 3}, {0, 1}
NAMES = ('node', 'python', 'chrome', 'esbuild', 'vitest', 'uvicorn', 'pytest')
open('/tmp/relay-review/lanes.pid', 'w').write(str(os.getpid()))
keep = {os.getpid()}; p = os.getppid()
while p > 1:
    keep.add(p); p = int(open(f'/proc/{p}/stat').read().rsplit(')', 1)[1].split()[1])
os.sched_setaffinity(0, WORK)

def timing():
    try: ino = str(os.stat(str(lock.LOCK)).st_ino)
    except FileNotFoundError: return False
    return any(f':{ino} ' in l and '->' not in l and 'FLOCK' in l for l in open('/proc/locks'))

def move(to):
    n = 0
    for d in os.listdir('/proc'):
        if not d.isdigit() or int(d) in keep: continue
        try:
            if not any(x in open(f'/proc/{d}/comm').read() for x in NAMES): continue
            if os.sched_getaffinity(int(d)) not in (ALL, WORK): continue   # timing lane processes hold 0-1: never touched
            for t in os.listdir(f'/proc/{d}/task'):
                if os.sched_getaffinity(int(t)) != to: os.sched_setaffinity(int(t), to); n += 1
        except OSError: pass
    return n

last, at = None, 0
while True:
    now = timing()
    if now != last or time.monotonic() - at > 5:
        n = move(WORK if now else ALL)
        if now != last: print(time.strftime('%T'), 'timing' if now else 'free', n, flush=True)
        last, at = now, time.monotonic()
    time.sleep(0.3)

import sys
s=open('src/activeWorkoutSequences.test.ts').read()
def r(a,b):
    global s
    assert s.count(a)==1,(a,s.count(a)); s=s.replace(a,b)
r("              const answer = await server.put(change);","              const answer = await server.put(change); (globalThis as any).dbg.push(`   put by ${id} rev ${change.revision} base ${change.base?.clientSessionId} draft ${change.draft?.clientSessionId} replace ${change.replace} -> rev ${answer.revision} ${answer.draft?.clientSessionId} conflict ${answer.conflict}`);")
r("    for (const device of devices) device.link = 'ok';\n    const finisher","    const show = (w: string) => { for (const d of devices) (globalThis as any).dbg.push(`${w}: ${d.id} ${d.sync.status}/${d.tab?.status} local ${d.local?.clientSessionId} [${keysOf(d.local?.movements ?? [])}] base ${d.base.revision} ${d.base.draft?.clientSessionId} queue ${d.queue.map((q) => q.workout)} server ${server.now.revision} ${server.now.draft?.clientSessionId}`); };\n    (globalThis as any).dbg.push(`saved ${[...saved.keys()]} review ${review?.clientSessionId}`); show('start');\n    for (const device of devices) device.link = 'ok';\n    const finisher")
r("      await sync(finisher);\n","      show('reopened'); await sync(finisher); show('review');\n")
r("    const mine = keysOf(device.local.movements);\n","    const mine = keysOf(device.local.movements); show('before');\n")
r("!.resolve(true);\n","!.resolve(true); show('resolved');\n")
i=s.index("    let settled = 0;")
s="// @ts-nocheck\n"+s[:i]+'''    if (older) return;
    for (const seed of [SEEDS]) { (globalThis as any).dbg = []; const r = await run(seed, older); (await import('node:fs')).appendFileSync('/tmp/relay-review/safe-removal/d17/dbg.txt', `== ${seed} ${r.faults.join('; ')}\\n${(globalThis as any).dbg.slice(-22).join('\\n')}\\n`); }
  });
'''.replace('SEEDS',sys.argv[1])
open('src/tmpDbg.test.ts','w').write(s)

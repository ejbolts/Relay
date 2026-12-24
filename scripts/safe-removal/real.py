s=open('src/activeWorkoutSequences.test.ts').read()
def r(a,b):
    global s
    assert s.count(a)==1,(a,s.count(a)); s=s.replace(a,b)
r("import { SharedWorkoutServer } from './sharedWorkoutTestServer';","import { SharedWorkoutServer, countPuts, finishes } from './tmpRealServer';")
r("unique('workout ')","crypto.randomUUID()")
r("new SharedWorkoutServer({ revision: 0, draft: null }, older)","await SharedWorkoutServer.fresh()")
r("device: 'setup', number: 1","device: crypto.randomUUID(), number: 1")
r("await server.put({ revision: 0, base: null","await server.put({ revision: (await server.read()).revision, base: null")
r("unique(`device ${id} start `)","crypto.randomUUID()")
r("it.each([false, true])","it.each([false])")
i=s.index("    let settled = 0;")
s="// @vitest-environment node\n// @ts-nocheck\n"+s[:i]+'''    let asked = 0; const bad: string[] = []; const RUN = Number(process.env.SEQ_RUNS);
    const end = Date.now() + 80_000; let seed = 1;
    for (; seed <= RUN && Date.now() < end; seed += 1) {
      const result = await run(seed, older).catch((e) => ({ asked: false, faults: [String(e.message).slice(0, 600)], log: [] }));
      if (result.asked) asked += 1;
      if (result.faults.length) bad.push(`--- ${seed}: ${result.faults.join('; ')}\\n${bad.length ? '' : result.log.join('\\n')}`);
    }
    (await import('node:fs')).writeFileSync('/tmp/relay-review/safe-removal/d17/real2.txt', `runs ${seed - 1} asked ${asked} faults ${bad.length} puts ${countPuts()} finishes ${finishes}\\n${bad.slice(0, 5).join('\\n')}\\n`);
  },
);
'''
open('src/tmpSequences.test.ts','w').write(s)

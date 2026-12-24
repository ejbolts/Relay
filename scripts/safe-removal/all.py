# lists every fault instead of stopping at the first: all.py <name> [module for workoutDraft]
import sys
s=open('src/activeWorkoutSequences.test.ts').read()
i=s.index("    let settled = 0;")
rule=sys.argv[2] if len(sys.argv)>2 else None
if rule: s=s.replace("} from './workoutDraft'","} from './"+rule+"'",1); i=s.index("    let settled = 0;")
s="// @ts-nocheck\n"+s[:i]+'''    const bad: string[] = []; let asked = 0; const kinds: Record<string, number> = {};
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const result = await run(seed, older);
      if (result.asked) asked += 1;
      if (result.faults.length) { bad.push(`--- ${seed}: ${result.faults.join('; ')}\\n${bad.length < 1 ? result.log.join('\\n') : ''}`); const k = result.faults[0].replace(/[a-z]*-?\\d+(-\\d+)?/g, 'N').slice(0, 60); kinds[k] = (kinds[k] ?? 0) + 1; }
    }
    (await import('node:fs')).appendFileSync('/tmp/relay-review/safe-removal/d17/all.txt', `== NAME older=${older} faults ${bad.length} asked ${asked} of ${RUNS} ${JSON.stringify(kinds)}\\n${bad.join('\\n')}\\n`);
  },
);
'''.replace('NAME',sys.argv[1])
open('src/tmp'+sys.argv[1]+'.test.ts','w').write(s)

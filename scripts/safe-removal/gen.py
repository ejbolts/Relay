s=open('src/activeWorkoutSequences.test.ts').read()
for name,mod in (('Old','./tmpOldSync'),('Old9','./tmpOld9Sync')):
    t=s.replace("'./activeWorkoutSynchronizer'",f"'{mod}'")
    i=t.index("    let settled = 0;")
    t=t[:i]+f'''    if (older) return;
    const bad: string[] = [];
    for (let seed = 1; seed <= RUNS; seed += 1) {{
      const {{ faults }} = await run(seed, older);
      if (faults.length) bad.push(`${{seed}}: ${{faults[0]}}`);
    }}
    (await import('node:fs')).appendFileSync('{'/tmp/relay-review/safe-removal/d17/gen.txt'}', `{name} ${{bad.length}} of ${{RUNS}}: ${{bad.slice(0, 6).join(' | ')}}\\n`);
    expect(1).toBe(1);
  }},
);
'''
    t=t.replace("import { expect, it } from 'vitest';","// @ts-nocheck\nimport { expect, it } from 'vitest';")
    open(f'src/tmp{name}Seq.test.ts','w').write(t)

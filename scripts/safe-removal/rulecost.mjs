import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const { transformSync } = createRequire('/home/user/wt/safe-removal/frontend/package.json')('esbuild');
const src = readFileSync('/home/user/wt/safe-removal/frontend/src/workoutSupersets.ts', 'utf8');
const { code } = transformSync(src, { loader: 'ts', format: 'esm' });
const { dissolveLoneSupersets } = await import(`data:text/javascript,${encodeURIComponent(code)}`);
for (const [name, key] of [['no supersets', () => null], ['all in pairs', (i) => `p${i >> 1}`]]) {
  const list = Array.from({ length: 20 }, (_, i) => ({ key: i, supersetKey: key(i) })); let kept = 0; const n = 200000; const t = performance.now();
  for (let i = 0; i < n; i += 1) kept += dissolveLoneSupersets(list) === list ? 1 : 0;
  console.log(name, '20 exercises:', ((performance.now() - t) / n * 1000).toFixed(2), 'microseconds a call', kept === n);
}

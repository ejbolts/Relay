import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = Number(process.argv[2] ?? 8401);
const s = await open({ port, account: 'sample-regular', device: '390x844' });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const T = p.locator('.movement-card [aria-label="Duration minutes"]').first();
const H = p.locator('[aria-label="Workout duration hours"]'), M = p.locator('[aria-label="Workout duration minutes"]');
const ST = p.locator('[aria-label="Workout start time"]'), EN = p.locator('[aria-label="Workout end time"]');
const st = async () => `H=${await H.inputValue()} M=${await M.inputValue()} st=${await ST.inputValue()} en=${await EN.inputValue()} t=${await T.count() ? await T.inputValue() : '-'} head=${(await p.locator('.logger-screen .overlay-header-copy').innerText()).split('\n').at(-1)}`;
let n = 0;
async function run(label, opts, steps) {
  const name = 'Len ' + Date.now() + ' ' + (++n);
  const w = await make(s, { name, duration_minutes: 30, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 1800, distance_km: 5, calories_kcal: 300, ...opts.set })] }], ...opts.w });
  await edit(s, name);
  if (port === 8402) { await p.locator('[aria-label^="Edit time and distance"]').first().click(); }
  const out = [await st()];
  for (const f of steps) { await f(); await p.waitForTimeout(60); out.push(await st()); }
  await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click();
  await p.waitForTimeout(700);
  const err = await p.locator('.logger-screen [role="alert"]:visible').allInnerTexts().catch(() => []);
  const dlg = await p.locator('[role="dialog"]:visible, dialog[open]').allInnerTexts();
  const b = await get(s, w.id);
  console.log(`\n${label}\n  ` + out.join('\n  '));
  console.log('  saved', b.duration_minutes, b.start_time, b.end_time, b.movements[0].sets.map(x => [x.duration_seconds, x.distance_km, x.calories_kcal]), 'rev', b.revision, 'err', err, 'dlg', dlg.map(x => x.slice(0, 150)));
}
const f = (loc, v) => () => loc.fill(v);
await run('time only', {}, [f(T, '45')]);
await run('time shorter', {}, [f(T, '20')]);
await run('time, then length by hand longer', {}, [f(T, '45'), f(M, '50'), f(T, '40')]);
await run('length by hand, then time', {}, [f(M, '50'), f(T, '40')]);
await run('hours by hand after time', {}, [f(T, '45'), f(H, '1')]);
await run('time then start/end then cleared', {}, [f(T, '45'), f(ST, '08:00'), f(EN, '09:00'), f(T, '20'), f(ST, ''), f(EN, '')]);
await run('start only, time, then start removed', {}, [f(ST, '08:00'), f(T, '45'), f(ST, '')]);
await run('emptied, retyped', {}, [f(T, ''), f(T, '1:05:00')]);
await run('emptied and saved', {}, [f(T, '')]);
await run('0', {}, [f(T, '0')]);
await run('has start/end = cardio; time longer', { w: { start_time: '08:00', end_time: '08:30' } }, [f(T, '45')]);
await run('has start/end = cardio; time shorter', { w: { start_time: '08:00', end_time: '08:30' } }, [f(T, '20')]);
await run('length by hand back to equal, then time', {}, [f(M, '31'), f(M, '30'), f(T, '40')]);
await run('over 24h', {}, [f(T, '25:00:00')]);
console.log(s.problems);
await s.close();

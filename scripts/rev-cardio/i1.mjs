// about 60 generated cardio-only workouts: save untouched, compare everything the server returns; then one changed field
import { guard, open, api, exercises, make, set, get, OUT } from './lib.mjs';
const port = Number(process.argv[2]); const from = Number(process.argv[3] ?? 0), to = Number(process.argv[4] ?? 60);
const s = await open({ port, account: 'sample-admin', device: '390x844' });
const p = s.page; await guard(s); p.setDefaultTimeout(9000);
const ex = (await exercises(s)).filter(e => e.kind === 'cardio');
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647; const pickOf = (a) => a[Math.floor(rnd() * a.length)]; const maybe = (f, q = .7) => rnd() < q ? f() : null;
const mk = () => ({ duration_seconds: maybe(() => pickOf([0, 45, 450, 1770, 1800, 3930, 7200, Math.floor(rnd() * 9000)]), .9), distance_km: maybe(() => pickOf([0, .4, 5.25, 12.345, 42.195])), calories_kcal: maybe(() => pickOf([0, 99, 320, 1200])), average_heart_rate_bpm: maybe(() => pickOf([20, 151, 250])), speed_kph: maybe(() => pickOf([0, 10.7, 33.33]), .5), steps_per_minute: maybe(() => pickOf([88, 120.5]), .3), incline_percent: maybe(() => pickOf([0, 1.5, 15]), .4), rpe: maybe(() => pickOf([5, 6.5, 7, 10]), .5), notes: maybe(() => pickOf(['Set note', 'Ünïcode 🏃', 'long words '.repeat(30).trim()]), .3), rest_seconds: maybe(() => 75, .2), target_reps: maybe(() => 3, .1), reps: maybe(() => 2, .1), bodyweight_kg: maybe(() => 81.2, .2), percentile: maybe(() => 44, .1), failed: rnd() < .1, set_type: rnd() < .15 ? 'warmup' : 'normal', completed: rnd() < .85 });
const pp = (x) => ({ ...x, revision: 0, updated_at: 0, movements: x.movements.map(m => ({ ...m, id: 0, superset_group_id: m.superset_group_id ? 1 : null, sets: m.sets.map(z => ({ ...z, id: 0 })) })) });
let same = 0; const odd = [];
const made = [];
for (let i = 0; i < to; i++) {
  const n = pickOf([1, 1, 1, 2, 3]); const list = [...ex].sort(() => rnd() - .5).slice(0, n); const key = n > 1 && rnd() < .5 ? 'ss' : null;
  const clock = rnd() < .2;
  const movements = list.map(e => { const sets = Array.from({ length: pickOf([1, 1, 2, 3]) }, mk); sets[0].completed = true; return { exercise_id: e.id, notes: maybe(() => 'Note ' + i, .5), superset_key: key, cardio_metrics: n === 1 && rnd() < .5 ? { average_power_watts: 210, average_mets: 8.5, elevation_gain_m: 120 } : null, sets: sets.map(set) }; });
  const cardio = Math.ceil(movements.flatMap(m => m.sets).filter(z => z.completed).reduce((a, z) => a + (z.duration_seconds ?? 0), 0) / 60);
  const body = { name: 'Gen ' + port + '-' + i + '.', workout_date: '2026-12-25', notes: maybe(() => 'WN ' + i, .4), duration_minutes: Math.min(1440, Math.max(1, cardio + pickOf([0, 0, 0, 12]))), ...(clock ? { start_time: '08:00', end_time: null } : {}), movements };
  if (clock) { const m = body.duration_minutes; if (m < 900) body.end_time = `${String(8 + Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; else body.start_time = null; }
  if (i >= from) made.push([i, body]);
}
for (const [i, body] of made) {
  const w = await make(s, body); const before = await get(s, w.id);
  await p.goto(s.base + '/#dashboard'); await p.reload();
  const { openById } = await import('./byid.mjs'); await openById(s, body.name);
  await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click();
  for (let t = 0; t < 40 && (await get(s, w.id)).revision === before.revision; t++) await p.waitForTimeout(100);
  const after = await get(s, w.id); const A = JSON.stringify(pp(before)), B = JSON.stringify(pp(after));
  if (after.revision > before.revision && A === B) same++; else { const d = []; const walk = (a, b, k) => { if (a && b && typeof a === 'object') for (const q of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[q], b[q], k + '.' + q); else if (a !== b) d.push(`${k}: ${a} -> ${b}`); }; walk(pp(before), pp(after), ''); odd.push([i, after.revision, (await p.locator('.logger-screen [role=alert]:visible').allInnerTexts()).join(), d.slice(0, 6)]); }
  await api(s, 'DELETE', '/workouts/' + w.id);
}
console.log('same', same, 'of', made.length); for (const o of odd) console.log(JSON.stringify(o).slice(0, 400));
console.log([...new Set(s.problems)].slice(0, 5));
await s.close();

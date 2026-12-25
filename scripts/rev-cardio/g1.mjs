import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = Number(process.argv[2]);
const s = await open({ port, account: 'sample-regular', device: '390x844' });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const fresh = async (tag) => { const name = tag + ' ' + Date.now(); const w = await make(s, { name, duration_minutes: 30, movements: [{ exercise_id: E('Running').id, cardio_metrics: { average_power_watts: 200, average_mets: 8, elevation_gain_m: 50 }, sets: [set({ duration_seconds: 1800, distance_km: 5, average_heart_rate_bpm: 150 })] }] }); await edit(s, name); return w; };
const T = p.locator('.movement-card [aria-label="Duration minutes"]').first();
const openRow = async () => { if (port === 8402) await p.locator('[aria-label^="Edit time and distance"]').first().click(); };
// double tap
let w = await fresh('Dbl'); await openRow(); await T.fill('40');
let puts = 0; p.on('request', r => { if (r.method() === 'PUT' && /api\/workouts\//.test(r.url())) puts++; });
const sv = p.locator('.logger-screen button', { hasText: /^Save$/ }).first();
await sv.dblclick(); await p.waitForTimeout(1200);
let a = await get(s, w.id); console.log('double tap: puts', puts, 'rev', a.revision, a.duration_minutes, a.movements[0].sets[0].duration_seconds);
// keep my version
w = await fresh('Keep'); await openRow();
const other = { name: w.name, workout_date: w.workout_date, category: 'cardio', notes: 'other device', duration_minutes: 30, start_time: null, end_time: null, base_revision: 1, movements: [{ exercise_id: E('Running').id, notes: null, sets: [set({ duration_seconds: 2400, distance_km: 5 })] }] };
await api(s, 'PUT', '/workouts/' + w.id, other);
await T.fill('41'); await sv.click(); await p.waitForTimeout(900);
await p.locator('dialog[open] button', { hasText: 'Keep my version' }).click(); await p.waitForTimeout(1000);
a = await get(s, w.id); console.log('keep mine', a.revision, a.notes, a.duration_minutes, a.movements[0].sets[0].duration_seconds, a.movements[0].sets[0].average_heart_rate_bpm);
// load latest
w = await fresh('Load'); await openRow();
await api(s, 'PUT', '/workouts/' + w.id, other);
await T.fill('41'); await sv.click(); await p.waitForTimeout(900);
await p.locator('dialog[open] button', { hasText: 'Load latest' }).click(); await p.waitForTimeout(1500);
for (const ms of [500, 1500, 3000]) { await p.waitForTimeout(ms); console.log('load latest +' + ms, 'logger', await p.locator('.logger-screen').count(), 'time', await T.inputValue({ timeout: 500 }).catch(() => '-'), 'dlg', await p.locator('dialog[open]').allInnerTexts(), 'toast', (await p.locator('[class*=toast]').locator('visible=true').allInnerTexts()).join('|').slice(0, 200)); }
await p.screenshot({ path: OUT + `g1-load-${port}.png` });
a = await get(s, w.id); console.log('  saved', a.revision, a.notes, a.duration_minutes, a.movements[0].sets[0].duration_seconds);
// no signal
w = await fresh('Off'); await openRow(); await T.fill('42');
await s.context.setOffline(true); await sv.click(); await p.waitForTimeout(1500);
console.log('offline alert', await p.locator('[role=alert]:visible').allInnerTexts(), 'logger', await p.locator('.logger-screen').count(), 'time', await T.inputValue().catch(() => '-'), 'toast', (await p.locator('[class*=toast]').locator('visible=true').allInnerTexts()).join('|').slice(0, 200));
await p.screenshot({ path: OUT + `g1-off-${port}.png` });
await s.context.setOffline(false); await p.waitForTimeout(500);
if (await p.locator('.logger-screen').count()) await sv.click(); await p.waitForTimeout(3000);
a = await get(s, w.id); console.log('back online', a.revision, a.duration_minutes, a.movements[0].sets[0].duration_seconds);
console.log(s.problems.map(x => x.slice(0, 120)));
await s.close();

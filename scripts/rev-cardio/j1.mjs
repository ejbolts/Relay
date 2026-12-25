// photo, partner, machine, other tests: old client-made session via the cardio form itself; sample-edge; keyboard; names
import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = Number(process.argv[2]);
const s = await open({ port, account: 'sample-edge', device: '390x844' });
const p = s.page; await guard(s);
const l = (await api(s, 'GET', '/workouts')).body;
const co = l.filter(w => w.movements.every(m => m.exercise.kind === 'cardio'));
console.log('edge workouts', l.length, 'cardio only', co.length, co.slice(0, 5).map(w => w.name.slice(0, 60)));
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
console.log('kinds', ex.filter(e => e.kind === 'cardio').map(e => e.name.slice(0, 70)).join(' | ').slice(0, 600));
const custom = ex.filter(e => e.kind === 'cardio' && e.is_custom)[0] ?? E('Rowing');
const w = await make(s, { name: 'Edge cardio ' + Date.now(), duration_minutes: 1440, notes: 'n'.repeat(80), movements: [{ exercise_id: custom.id, notes: 'Averyveryverylongunbrokenwordthatneverends'.repeat(3), sets: [set({ duration_seconds: 86399, distance_km: 9999.99, calories_kcal: 100000, average_heart_rate_bpm: 250, speed_kph: 99.99, steps_per_minute: 499.9, incline_percent: 99.5, rpe: 9.5, notes: 'Setnote'.repeat(20) })] }, { exercise_id: E('Running').id, sets: [set({ duration_seconds: null, distance_km: null })] }] });
await edit(s, w.name);
console.log((await vals(p)).map(x => x.slice(0, 70)).join('; '));
console.log('names', await p.locator('.logger-screen').ariaSnapshot().then(t => t.split('\n').filter(x => /textbox|spinbutton|combobox/.test(x)).map(x => x.trim()).join('\n')));
await p.screenshot({ path: OUT + `j1-${port}.png`, fullPage: true });
for (const width of [320, 360]) { await p.setViewportSize({ width, height: 780 }); await p.waitForTimeout(200); await p.screenshot({ path: OUT + `j1-${port}-${width}.png`, fullPage: true }); console.log(width, 'overflow', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); }
await p.locator('.logger-screen button', { hasText: /^Save$/ }).first().click(); await p.waitForTimeout(1500);
const a = await get(s, w.id); const st = (x) => JSON.stringify([x.duration_minutes, x.notes, x.movements.map(m => [m.notes, m.sets.map(({ id, ...r }) => r)])]);
console.log('SAME', st(a) === st(w), a.revision, (await p.locator('.logger-screen [role=alert]:visible').allInnerTexts()).join());
await s.close();

import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
for (const port of [8402, 8401]) for (const device of ['390x844', '360x780', '440x956']) {
const s = await open({ port, account: 'sample-regular', device });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const name = 'Err ' + Date.now();
const w = await make(s, { name, duration_minutes: 30, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 1800, distance_km: 5, average_heart_rate_bpm: 150 })] }] });
await edit(s, name);
// another device saves in between
const input = { name: w.name, workout_date: w.workout_date, category: 'cardio', notes: 'other device', duration_minutes: 30, start_time: null, end_time: null, base_revision: w.revision, movements: [{ exercise_id: E('Running').id, notes: null, sets: [set({ duration_seconds: 2400, distance_km: 5 })] }] };
console.log('other device', (await api(s, 'PUT', '/workouts/' + w.id, input)).status);
await p.locator('.logger-screen textarea[placeholder="Workout notes…"]').fill('mine');
await p.locator('button', { hasText: 'Save workout' }).click(); await p.waitForTimeout(1500);
const a = p.locator('.logger-screen [role=alert]:visible');
console.log(port, device, await a.allInnerTexts(), 'toast', (await p.locator('.toast, [class*=toast]').locator('visible=true').allInnerTexts()).join('|'), 'scrollY', await p.evaluate(() => scrollY), 'box', JSON.stringify((await a.count()) ? await a.first().boundingBox() : null), 'dialogs', await p.locator('dialog[open]').allInnerTexts());
await p.screenshot({ path: OUT + `f1-${port}-${device}.png` });
await s.close();
}

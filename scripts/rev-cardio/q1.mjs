// import CSV cardio + copied workout + older draft? + screenshot of read-only; scan result into the single form
import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = 8401;
const s = await open({ port, account: 'sample-regular', device: '390x844' });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const w = await make(s, { name: 'Scan ' + Date.now(), duration_minutes: 30, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 1800, distance_km: 5, rpe: 7, average_heart_rate_bpm: 140 })] }] });
await edit(s, w.name);
await p.route('**/api/cardio/scan', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ duration_minutes: 41, duration_seconds: 2472, distance_km: 6.1, calories_kcal: 410, average_heart_rate_bpm: null, average_speed_kph: null, average_steps_per_minute: null, incline_percent: null, warning: 'Check the distance.' }) }));
await p.locator('input[type=file]').first().setInputFiles(OUT + 'pk.png'); await p.waitForTimeout(700);
console.log((await vals(p)).join('; ')); console.log('warning', await p.locator('.cardio-entry [role=alert]').allInnerTexts());
await p.route('**/api/cardio/scan', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{"detail":"No numbers found."}' }));
await p.locator('input[type=file]').first().setInputFiles(OUT + 'pk.png'); await p.waitForTimeout(700);
console.log('failed scan', (await vals(p)).slice(0, 4).join('; '), await p.locator('.cardio-entry [role=alert]').allInnerTexts());
console.log(s.problems); await s.close();

import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = 8401;
const s = await open({ port, account: 'sample-regular', device: '390x844', context: { colorScheme: 'dark', reducedMotion: 'reduce' } });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
await p.evaluate(() => document.documentElement.dataset.theme); 
const f = { duration_seconds: 1770, distance_km: 5.25, calories_kcal: 320, average_heart_rate_bpm: 151, speed_kph: 10.7, incline_percent: 1.5, rpe: 7 };
const A = await make(s, { name: 'DkOne ' + Date.now(), duration_minutes: 30, movements: [{ exercise_id: E('Running').id, notes: 'Easy', sets: [set(f)] }] });
const B = await make(s, { name: 'DkThree ' + Date.now(), duration_minutes: 95, movements: [{ exercise_id: E('Running').id, sets: [set(f), set({ ...f, duration_seconds: 3930, distance_km: 12.35 }), set({ duration_seconds: 450 })] }] });
for (const w of [A, B]) {
  await edit(s, w.name); await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await p.waitForTimeout(200); await p.screenshot({ path: OUT + `l1-${w.name.slice(0, 5)}-1.png`, fullPage: true });
  for (const [width, z] of [[390, 2], [320, 2]]) { await p.setViewportSize({ width, height: 844 }); await p.evaluate(z => { document.documentElement.style.fontSize = z * 100 + '%'; }, z); await p.waitForTimeout(250); await p.screenshot({ path: OUT + `l1-${w.name.slice(0, 5)}-${width}.png`, fullPage: true }); console.log(w.name.slice(0, 7), width, 'overflow', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)); }
  await p.setViewportSize({ width: 390, height: 844 }); await p.evaluate(() => { document.documentElement.style.fontSize = ''; });
}
// keyboard only on the single entry
await edit(s, A.name);
await p.locator('[aria-label="Go back"]').first().focus();
const order = [];
for (let i = 0; i < 22; i++) { await p.keyboard.press('Tab'); order.push(await p.evaluate(() => { const e = document.activeElement; const st = getComputedStyle(e); return (e.getAttribute('aria-label') || e.innerText || e.tagName).slice(0, 30).replace(/\n/g, ' ') + (st.outlineStyle !== 'none' || st.boxShadow !== 'none' ? '' : ' (NO RING)'); })); }
console.log(order.join(' > '));
console.log(s.problems);
await s.close();

// The live logger's Min column at narrow widths and 200 % text; the mixed editor too.
import { guard, open, api, exercises, make, set, get, edit, vals, pick, OUT } from './lib.mjs';
const port = Number(process.argv[2]);
const s = await open({ port, account: 'sample-regular', device: '390x844' });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const name = 'Mix ' + Date.now();
await make(s, { name, category: 'push', duration_minutes: 90, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 3930, distance_km: 12.35, calories_kcal: 720, average_heart_rate_bpm: 151, speed_kph: 11.3, incline_percent: 1.5 }), set({ duration_seconds: 450, distance_km: 1.5 })] }, { exercise_id: E('Barbell Bench Press').id, sets: [set({ reps: 5, weight_kg: 80 })] }] });
await edit(s, name);
await p.locator('[aria-label="Edit time and distance for set 1"]').first().click(); await p.waitForTimeout(300);
for (const [width, zoom] of [[320, 1], [344, 1], [360, 1], [390, 1], [440, 1], [320, 2], [390, 2]]) {
  await p.setViewportSize({ width, height: 844 });
  await p.evaluate(z => { document.documentElement.style.fontSize = z === 1 ? '' : z * 100 + '%'; }, zoom); await p.waitForTimeout(250);
  const r = await p.evaluate(() => { const e = document.querySelector('[aria-label="Duration minutes"]'); const c = document.createElement('canvas').getContext('2d'); const st = getComputedStyle(e); c.font = st.font; const pad = parseFloat(st.paddingLeft) + parseFloat(st.paddingRight); return { v: e.value, room: Math.round(e.clientWidth - pad), need: Math.round(c.measureText(e.value).width), font: st.fontSize, pageOverflow: document.documentElement.scrollWidth - innerWidth }; });
  console.log(port, width, zoom, JSON.stringify(r));
  await p.locator('.movement-card').first().screenshot({ path: OUT + `h3-${port}-${width}-${zoom}.png` });
}
console.log(s.problems);
await s.close();

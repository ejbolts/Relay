// steps on a run in rows; copied workout; label tap targets; two pinned? ; time field in sets with tick only; untick exercise
import { guard, open, api, exercises, make, set, get, edit, vals, OUT } from './lib.mjs';
const port = Number(process.argv[2] ?? 8401);
const s = await open({ port, account: 'sample-heavy', device: '390x844' });
const p = s.page; await guard(s);
const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n);
const w = await make(s, { name: 'HvTick ' + Date.now(), duration_minutes: 30, movements: [{ exercise_id: E('Running').id, sets: [set({ duration_seconds: 1800, distance_km: 5, calories_kcal: 300 })] }, { exercise_id: E('Stair Climber').id, sets: [set({ duration_seconds: 600, steps_per_minute: 90, speed_kph: 4 })] }] });
await edit(s, w.name);
await p.locator('[aria-label="Finish Running"]').click(); await p.waitForTimeout(500);
await p.screenshot({ path: OUT + 'm1-finished.png' });
console.log('finished', (await p.locator('.movement-card').first().innerText()).replace(/\n+/g, ' | ').slice(0, 200));
await p.locator('[aria-label*="Running as not finished"]').click(); await p.waitForTimeout(500);
console.log('unfinished', (await p.locator('.movement-card').first().innerText()).replace(/\n+/g, ' | ').slice(0, 200), (await vals(p)).slice(0, 4).join('; '));
// focus kept while typing; emptied unusual field stays when set count changes
await p.locator('[aria-label="Average speed kilometres per hour"]').last().fill(''); console.log('stair speed field after emptying', await p.locator('.movement-card').last().locator('[aria-label="Average speed kilometres per hour"]').count());
const small = await p.evaluate(() => [...document.querySelectorAll('.logger-screen button, .logger-screen input, .logger-screen select, .logger-screen textarea, .logger-screen summary')].filter(e => e.offsetParent && e.type !== 'file').map(e => [e.getAttribute('aria-label') || e.innerText, e.getBoundingClientRect()]).filter(([, r]) => r.height < 44 || r.width < 44).map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`));
console.log('small targets', small);
await p.locator('[aria-label="Go back"]').first().click(); await p.waitForTimeout(400); console.log('back asks', await p.locator('dialog[open]').allInnerTexts());
await p.locator('dialog[open] button', { hasText: 'Discard' }).last().click(); await p.waitForTimeout(600);
// open and back untouched: no question
await edit(s, w.name); const T = p.locator('[aria-label="Duration minutes"]').first(); await T.click(); await T.fill('31'); await T.fill('30');
await p.locator('[aria-label="Go back"]').first().click(); await p.waitForTimeout(500); console.log('untouched back', await p.locator('dialog[open]').allInnerTexts(), await p.locator('.logger-screen').count());
console.log(s.problems); await s.close();

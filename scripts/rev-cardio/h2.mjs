import { guard, open, api, exercises, make, set, get, edit, vals, pick, OUT } from './lib.mjs';
const port = Number(process.argv[2]); const device = process.argv[3] ?? '390x844';
const s = await open({ port, account: 'sample-new', device });
const p = s.page; await guard(s);
await p.locator('.app-tab', { hasText: 'Start' }).click(); await p.waitForTimeout(700);
await p.locator('button', { hasText: /^Empty$/ }).locator('visible=true').last().click(); await p.waitForTimeout(1500);
const clear = async () => { for (let i = 0; i < 3; i++) { const d = p.locator('dialog[open] button, [role=dialog]:visible button').filter({ hasText: /Not now|Skip|Got it|Close|Exit/ }).locator('visible=true'); if (await d.count()) { await d.first().click().catch(() => {}); await p.waitForTimeout(300); } } };
await clear();
await pick(p, 'Running'); await clear();
const T = p.locator('.movement-card [aria-label="Duration minutes"]').first();
console.log('live fields', (await vals(p)).join('; ').slice(0, 400), 'cardio-entry', await p.locator('.cardio-entry').count(), 'footer add', await p.locator('.add-set-button').count());
const w = async () => T.evaluate(e => ({ type: e.type, w: e.clientWidth, sw: e.scrollWidth, v: e.value }));
for (const t of port === 8401 ? ['7:30', '12:34', '1:05:30', '45'] : ['8', '45', '125']) { await T.fill(t); console.log(t, JSON.stringify(await w())); await p.screenshot({ path: OUT + `h2-${port}-${device}-${t.replace(/:/g, '_')}.png` }); }
if (port === 8401) { await T.fill('7:30'); }
await p.locator('.movement-card [aria-label="Distance kilometres"]').first().fill('1.5');
await p.waitForTimeout(1500);
await p.reload(); await p.waitForTimeout(2500); await clear();
if (!(await p.locator('.logger-screen').count())) { console.log('after reload:', (await p.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 200)); await p.locator('button', { hasText: /Resume|Continue|Return/ }).locator('visible=true').first().click().catch(e => console.log('no resume')); await p.waitForTimeout(800); }
console.log('after reload', (await vals(p)).join('; ').slice(0, 300));
await p.locator('.row-complete-button').first().click(); await p.waitForTimeout(700);
console.log('ticked', (await p.locator('.movement-card').first().innerText()).replace(/\n+/g, ' | ').slice(0, 300));
await p.screenshot({ path: OUT + `h2-${port}-${device}-ticked.png` });
await p.locator('.add-set-button').first().click(); await p.waitForTimeout(500);
console.log('second set', (await vals(p)).join('; ').slice(0, 300));
await p.locator('.row-complete-button').nth(1).click(); await p.waitForTimeout(500);
await p.locator('.logger-screen button', { hasText: /^Finish/ }).locator('visible=true').first().click(); await p.waitForTimeout(2500);
console.log('dialog', (await p.locator('dialog[open]').allInnerTexts()).join('|').slice(0, 200));
const l = (await api(s, 'GET', '/workouts')).body;
console.log('saved', JSON.stringify(l.slice(0, 1).map(x => [x.name, x.category, x.duration_minutes, x.movements.map(m => m.sets.map(z => [z.duration_seconds, z.distance_km, z.completed]))])));
console.log(s.problems);
await s.close();

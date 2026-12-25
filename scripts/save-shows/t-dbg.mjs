import { start, watch, btn, signs, say } from './flows.mjs';
const s = await start({ target: 8422, offset: 19000 }); const { page, L } = s;
await btn(page, 'View 1 workout for Dec 20').click();
await btn(page, '^Edit workout').click();
await page.getByLabel('Workout end time').fill('08:' + (10 + Math.floor(Math.random() * 45))); await page.waitForTimeout(400);
L.reads(10000, /workouts\/snapshot/);
import('./idb.mjs').then(async (m) => say(await m.copies(page)));
await page.getByRole('button', { name: 'Save', exact: true }).first().click();
const t0=Date.now(); let last;
const { appWorkout } = await import('./state.mjs');
while (Date.now()-t0<33000) { const txt=(await page.locator('main').innerText()).replace(/\s+/g,' '); const v=[txt.match(/Pull A Sun 20 Dec . [^·]+· \S+ \S+ \S+ \S+ \S+ \S+/)?.[0], JSON.stringify(await appWorkout(page, '2026-12-20'))].join(' # '); if (v!==last) say(((Date.now()-t0)/1000).toFixed(1), v); last=v; await page.waitForTimeout(200); }
await s.end();

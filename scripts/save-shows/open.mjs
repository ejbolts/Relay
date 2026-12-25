// node open.mjs <port> [ms]: how soon each screen has its content when the app is opened after a save, on a slow line.
import { start, btn, say } from './flows.mjs';
import { appWorkout } from './state.mjs';
const MS = +(process.argv[3] ?? 10000);
const s = await start({ target: +process.argv[2], offset: 14600 + Math.floor(Math.random() * 90), hash: '#dashboard' }); const { page, L, context, base } = s;
for (const t of ['Training', 'Body', 'Social', 'Home']) { await btn(page, `^${t}$`).click(); await page.waitForTimeout(1500); }
await btn(page, '^Training$').click(); for (const t of ['Exercises', 'Cardio', 'Routines', 'Sessions']) { await page.getByRole('tab', { name: t }).click({ timeout: 2000 }).catch(() => {}); await page.waitForTimeout(1500); }
// The last thing before closing is a small save, whose follow-up reads never come.
await page.evaluate(async () => { const r = await fetch('/api/training-preferences'); return r.status; });
L.delay = (r) => (r.method === 'GET' ? MS : 0);
if (process.env.SAVE !== '0') {
  await page.locator('[data-date="2026-12-15"]').first().click(); await page.waitForTimeout(500); await btn(page, '^Edit workout').click(); await page.waitForTimeout(800);
  await page.getByLabel('Workout end time').fill(`23:${10 + (Date.now() % 45)}`); await page.getByRole('button', { name: 'Save', exact: true }).first().click(); await page.waitForTimeout(700);
}
await page.close();
const settle = async (p, what, go) => { const t0 = Date.now(); await go(); let last = ''; let first = null, same = 0; for (;;) { const t = (await p.locator('main').innerText({ timeout: 3000 }).catch(() => '')).replace(/\s+/g, ' '); const busy = !t || /Loading|Preparing/.test(t) || (await p.locator('main [class*=skeleton]:visible, main [aria-busy=true]:visible').count()) > 0; if (!busy && t.length > 120) { first ??= Date.now() - t0; break; } if (Date.now() - t0 > 45000) break; last = t; await p.waitForTimeout(100); } say(what.padEnd(10), first === null ? 'NOT in 45 s: ' + last.slice(0, 90) : `${(first / 1000).toFixed(1)} s`); };
const p = await context.newPage(); await settle(p, 'Home', () => p.goto(`${base}/#dashboard`));
for (const t of ['Training', 'Body', 'Social']) await settle(p, t, () => btn(p, `^${t}$`).click());
await btn(p, '^Training$').click(); for (const t of ['Exercises', 'Cardio', 'Routines']) await settle(p, t, () => p.getByRole('tab', { name: t }).click({ timeout: 2000 }).catch(() => {}));
await s.end().catch(() => {}); process.exit(0);

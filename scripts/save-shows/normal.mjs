// node normal.mjs <port>: requests and bytes after each save on an ordinary line (60 ms), and when the screen is right.
import { start, btn, say } from './flows.mjs';
import { appWorkout } from './state.mjs';
const s = await start({ target: +process.argv[2], offset: 14500 + Math.floor(Math.random() * 90), hash: '#history' }); const { page, L } = s;
L.delay = (r) => (/health/.test(r.url) ? 0 : 60);
const report = async (what, t0, right) => { let at = null; while (Date.now() - t0 < 9000) { if (at === null && await right()) at = Date.now() - t0; await page.waitForTimeout(60); } const r = L.log.filter((x) => !/photo|sharing/.test(x.u)); say(what.padEnd(10), 'right after', at, 'ms;', r.length, 'requests,', r.reduce((n, x) => n + x.b, 0), 'bytes;', Object.entries(r.reduce((n, x) => { const k = x.m + ' ' + x.u.split('?')[0].replace(/[0-9a-f-]{36}/, ':id'); n[k] = (n[k] ?? 0) + 1; return n; }, {})).map(([k, n]) => (n > 1 ? `${k} x${n}` : k)).sort().join(', ')); };
const close = async () => { for (let i = 0; i < 3 && await page.getByRole('dialog').count(); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); } };
const day = async (d) => { await close(); await page.locator(`[data-date="${d}"]`).first().click(); await page.waitForTimeout(600); await btn(page, '^Edit workout').click(); await page.waitForTimeout(800); };
const go = () => { L.log.length = 0; return Date.now(); };
await page.waitForTimeout(4000);
await day('2026-12-15'); const was = (await appWorkout(page, '2026-12-15'))[0].w[0]; await page.getByLabel('Workout end time').fill(`23:${10 + (Date.now() % 45)}`); let t = go(); await page.getByRole('button', { name: 'Save', exact: true }).first().click(); await report('edit', t, async () => (await appWorkout(page, '2026-12-15'))[0]?.w[0] !== was);
await day('2026-12-11').catch(async () => day('2026-12-10')); await btn(page, '^Delete workout').click(); await page.waitForTimeout(800); await page.getByRole('button', { name: /^Delete workout/ }).last().click(); await page.waitForTimeout(700); t = go(); await page.getByRole('button', { name: /Dismiss/ }).first().click(); await report('delete', t, async () => /^Create/.test(await page.locator('[data-date="2026-12-11"]').first().getAttribute('aria-label') ?? '') || /^Create/.test(await page.locator('[data-date="2026-12-10"]').first().getAttribute('aria-label') ?? ''));
await page.reload(); await page.waitForTimeout(500); t = Date.now(); L.log.length = 0; await page.reload(); await page.waitForTimeout(7000); const r = L.log.filter((x) => !/photo|sharing/.test(x.u)); say('opened     ', r.length, 'requests,', r.reduce((n, x) => n + x.b, 0), 'bytes');
for (const tab of ['Exercises', 'Sessions']) { L.log.length = 0; await page.getByRole('tab', { name: tab }).click(); await page.waitForTimeout(3000); const q = L.log.filter((x) => !/photo|sharing/.test(x.u)); say(tab.padEnd(10), q.length, 'requests,', q.reduce((n, x) => n + x.b, 0), 'bytes'); }
await s.end(); process.exit(0);

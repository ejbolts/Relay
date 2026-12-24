// How often, and how much, JSON is read and written in the 2.5 s after one tick.
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [, , side, port] = process.argv;
const { page, context, base, close } = await open({ port: Number(port), account: 'sample-regular', device: '390x844' }); page.setDefaultTimeout(60000);
const live = await (await context.request.get(`${base}/api/active-workout`)).json(); if (live.draft) await context.request.put(`${base}/api/active-workout`, { headers: { origin: base }, data: { revision: live.revision, base: live.draft, draft: null } });
await context.addInitScript(() => { const J = (window.__j = { on: false, w: 0, wb: 0, wt: 0, r: 0, rb: 0, rt: 0 }); const s = JSON.stringify, p = JSON.parse;
  JSON.stringify = (...a) => { const t = performance.now(); const out = s(...a); if (J.on && out?.includes?.('fromPrevious')) { J.w += 1; J.wb += out.length; J.wt += performance.now() - t; } return out; };
  JSON.parse = (...a) => { const t = performance.now(); const out = p(...a); if (J.on && a[0]?.includes?.('fromPrevious')) { J.r += 1; J.rb += a[0].length; J.rt += performance.now() - t; } return out; }; });
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload();
await page.addLocatorHandler(page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); });
await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 3000); await page.waitForTimeout(3000);
await page.locator('.next-session-actions button').first().click(); await page.locator('.movement-card').first().waitFor(); await page.waitForTimeout(3000);
for (const set of [2, 3, 4]) { await page.evaluate(() => Object.assign(window.__j, { on: true, w: 0, wb: 0, wt: 0, r: 0, rb: 0, rt: 0 })); await page.locator('.movement-card').first().getByRole('button', { name: `Complete set ${set}`, exact: true }).click(); await page.waitForTimeout(2500);
  console.log(side, `tick ${set}`, await page.evaluate(() => { const j = window.__j; j.on = false; return `draft written ${j.w} times, ${j.wb} characters, ${j.wt.toFixed(1)} ms; read ${j.r} times, ${j.rb} characters, ${j.rt.toFixed(1)} ms`; })); }
await close();

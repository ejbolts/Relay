// Live-workout sync requests after starting and after each tick, and whether the traffic goes quiet.
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [, , side, port] = process.argv;
const { page, context, base, close } = await open({ port: Number(port), account: 'sample-regular', device: '390x844' }); page.setDefaultTimeout(60000);
const live = await (await context.request.get(`${base}/api/active-workout`)).json(); if (live.draft) await context.request.put(`${base}/api/active-workout`, { headers: { origin: base }, data: { revision: live.revision, base: live.draft, draft: null } });
let seen = []; page.on('response', async (r) => { if (r.url().includes('/api/active-workout')) seen.push(`${r.request().method()} ${r.status()}`); });
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload();
await page.addLocatorHandler(page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); });
await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 3000);
const take = (what) => { console.log(side, what, seen.join(', ') || 'none'); seen = []; }; take('before starting:');
await page.locator('.next-session-actions button').first().click(); await page.locator('.movement-card').first().waitFor(); await page.waitForTimeout(8000); take('started, 8 s:');
for (const set of [2, 3, 4]) { await page.locator('.movement-card').first().getByRole('button', { name: `Complete set ${set}`, exact: true }).click(); await page.waitForTimeout(8000); take(`tick ${set}, 8 s:`); }
await page.waitForTimeout(12000); take('left alone 12 s:'); await close();

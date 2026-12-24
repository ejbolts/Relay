import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { centre } from '/tmp/relay-review/b-browser/benchlib.mjs';
const [, , side, port, run = '1'] = process.argv;
const { page, context, base, close } = await open({ port: Number(port), account: 'sample-heavy', device: '390x844' }); page.setDefaultTimeout(60000);
const live = await (await context.request.get(`${base}/api/active-workout`)).json(); if (live.draft) await context.request.put(`${base}/api/active-workout`, { headers: { origin: base }, data: { revision: live.revision, base: live.draft, draft: null } });
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload();
await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 5000);
await page.evaluate(() => document.querySelector('.next-session-actions button').click()); await page.locator('.movement-card').first().waitFor(); await page.waitForTimeout(2500);
const cdp = await context.newCDPSession(page);
const find = () => [...document.querySelectorAll('.workout-browser .row-complete-button:not(.done)')].find((e) => e.checkVisibility() && (e.getAttribute('aria-label') ?? '').includes('Complete set'));
for (let n = 1; n <= 9; n += 1) {
  const at = await centre(page, find); await page.waitForTimeout(80);
  const under = await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); const b = e?.closest('button, dialog, [role="status"], [role="dialog"], [class*="toast"]'); return `${b?.getAttribute('aria-label') ?? ''} <${b?.tagName.toLowerCase() ?? e?.tagName.toLowerCase()} class="${(b ?? e)?.className}">`.slice(0, 130); }, at);
  const done = () => page.evaluate(() => document.querySelectorAll('.workout-browser .row-complete-button.done').length); const was = await done();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(1500);
  const now = await done(); const overlays = await page.evaluate(() => [...document.querySelectorAll('dialog[open], [class*="toast"]')].filter((e) => e.checkVisibility()).map((e) => `${e.className}: ${e.innerText.replace(/\s+/g, ' ').slice(0, 60)}`));
  console.log(side, run, `tap ${n} at ${Math.round(at.x)},${Math.round(at.y)}`, now > was ? 'ticked' : 'NOT TICKED', '| under finger:', under, '| on top:', overlays.join(' ; ') || '-');
  if (now === was) await page.screenshot({ path: `nottick-${side}-${run}-${n}.png` });
}
await close();

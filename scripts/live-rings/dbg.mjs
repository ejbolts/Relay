import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const p = await open({ port: 8265, account: 'sample-regular', device: '390x844' }); const { page } = p;
await page.waitForTimeout(2000);
console.log(await page.evaluate(() => { const b = [...document.querySelectorAll('.live-session button, .next-session-actions .primary')].find((x) => x.checkVisibility()); b?.click(); return b?.textContent; }));
await page.waitForTimeout(6000); await page.screenshot({ path: 'dbg.png' });
console.log(await page.evaluate(() => [document.querySelector('.live-workout-sheet')?.hidden, !!document.querySelector('.workout-sheet-grab'), [...document.querySelectorAll('.live-workout-sheet button')].slice(0, 12).map((b) => b.className + '|' + (b.getAttribute('aria-label') ?? b.textContent))]));
await p.close();

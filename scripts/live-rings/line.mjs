import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const p = await open({ port: process.argv[2], account: 'sample-regular', device: '440x956' }); const { page } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
await page.evaluate(() => { window.seen = {}; const look = () => { for (const e of document.querySelectorAll('body *')) { const b = e.getBoundingClientRect(); if (b.width > 380 && b.height > 0 && b.height < 6 && e.checkVisibility({ opacityProperty: true })) { const c = getComputedStyle(e); const k = `${e.tagName}.${(e.className.baseVal ?? e.className)}`; (window.seen[k] ??= [Math.round(b.y), b.height, c.backgroundColor, c.position]); } } requestAnimationFrame(look); }; look(); });
await page.waitForTimeout(6000);
await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click()); await page.waitForTimeout(3000);
await page.evaluate(() => [...document.querySelectorAll('.live-workout-sheet button')].find((x) => /^Complete set/.test(x.getAttribute('aria-label') ?? ''))?.click()); await page.waitForTimeout(4000);
console.log(process.argv[2], JSON.stringify(await page.evaluate(() => window.seen), null, 1)); await p.close();

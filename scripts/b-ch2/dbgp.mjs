import { launch, home, logger, settle } from './common.mjs';
const b = await launch(); const p = await home(b, +process.argv[2], 'sample-regular'); await logger(p); const { page } = p;
const click = (re) => page.evaluate((re) => { const x = [...document.querySelectorAll('.workout-browser button, .exercise-picker button')].find((x) => new RegExp(re).test((x.getAttribute('aria-label') ?? '') + x.textContent) && x.checkVisibility()); x?.click(); return x?.outerHTML.slice(0, 120); }, re);
console.log(await click('Add exercise')); await page.waitForTimeout(1500); console.log('open', await page.evaluate(() => document.querySelectorAll('.exercise-picker').length));
console.log(await click('Close')); for (const t of [200, 500, 1500, 4000]) { await page.waitForTimeout(t); console.log(t, await page.evaluate(() => [...document.querySelectorAll('.exercise-picker')].map((e) => e.tagName + e.className + e.open))); }
await page.screenshot({ path: 'shots/dbgp.png' }); await b.close();

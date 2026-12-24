import { start } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const [port, tag, device] = process.argv.slice(2); const s = await start(port, 'sample-regular', 'light', device, '100', 7000); const { page } = s; const wait = (ms) => page.waitForTimeout(ms);
await page.locator('button[aria-label*="ettings"]').first().evaluate((e) => e.click()); await wait(1500);
await page.locator('button').filter({ hasText: /^Data/ }).first().evaluate((e) => e.click()); await wait(1500);
const b = page.locator('button').filter({ hasText: 'Restore backup' }).first(); await b.evaluate((e) => e.scrollIntoView({ block: 'center' })); await wait(700);
console.log(tag, device, await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => /Choose CSV|Import history|Export data|Download backup|Restore backup/.test(b.textContent) && b.getBoundingClientRect().width).map((b) => { const g = document.createRange(); g.selectNodeContents(b); return `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`; }).join(' | ')));
for (let q = 0, n = 0; q < 6 && n < 30; n++) { const had = await page.evaluate(() => { const c = [...document.querySelectorAll('dialog[open]')].at(-1)?.querySelector('button[aria-label^="Close"]'); c?.click(); return !!c; }); q = had ? 0 : q + 1; await wait(500); }
await b.evaluate((e) => { document.activeElement?.blur(); e.scrollIntoView({ block: 'center' }); }); await wait(500);
await page.screenshot({ path: `/tmp/relay-review/media/split-wraps/settings-backup-${tag}-${device}.png` }); await s.close();

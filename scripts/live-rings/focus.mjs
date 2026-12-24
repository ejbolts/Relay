// Who has the focus, and is it outlined: node focus.mjs port tag
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag] = process.argv.slice(2);
const p = await open({ port, account: 'sample-regular', device: '440x956' }); const { page } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
const who = async (step) => console.log(tag, step, await page.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); const b = e.getBoundingClientRect(); return `${e.tagName}.${e.className} visible=${e.matches(':focus-visible')} outline=${c.outline} box=${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)},${Math.round(b.height)}`; }));
await page.waitForTimeout(3000);
await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 });
for (let i = 0; i < 4; i++) { await page.waitForTimeout(2000); await who('open ' + i); if (i < 3) { await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(1500); await who('minimised ' + i); await page.evaluate(() => document.querySelector('.app-tab-start.live').click()); } }
await page.screenshot({ path: `focus-${tag}.png` }); await p.close();

// node rects.mjs port size text css  -> rects of the first rows' parts, plus a screenshot
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { readFileSync } from 'node:fs';
const [port, size, text, css] = process.argv.slice(2); const s = await open({ port, account: 'sample-regular', device: size }); const { page } = s;
await page.waitForSelector('.next-session-actions .primary, .live-session button');
await page.evaluate(([t, c]) => document.head.insertAdjacentHTML('beforeend', `<style>html{font-size:${t}% !important} ${c}</style>`), [text, css ? readFileSync(css, 'utf8') : '']);
await page.evaluate(() => ([...document.querySelectorAll('.live-session button')].find((b) => /Resume/.test(b.textContent)) ?? document.querySelector('.next-session-actions .primary')).click());
await page.waitForSelector('.workout-browser .add-set-button', { timeout: 30000 }); await page.waitForTimeout(1000);
await page.evaluate(() => [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent))?.click());
await page.waitForSelector('.exercise-picker .exercise-option'); await page.waitForTimeout(1000);
console.log(await page.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return `${e.tagName}.${String(e.className.baseVal ?? e.className).slice(0, 40)} x${Math.round(b.x)} y${Math.round(b.y)} ${Math.round(b.width)}x${Math.round(b.height)}`; }; return [document.querySelector('.exercise-picker'), ...[...document.querySelectorAll('.exercise-option')].slice(0, 2).flatMap((o) => [o, ...o.querySelectorAll('button, button svg, .exercise-muscle-help')])].map(r).join('\n'); }));
await page.screenshot({ path: 'rects.png' }); await s.close();

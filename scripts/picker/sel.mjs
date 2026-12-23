// real room for the text in each filter: node sel.mjs port widths  (a clone sized to its content tells what it needs)
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, widths] = process.argv.slice(2); const s = await open({ port, account: 'sample-regular', device: '320x568' }); const { page } = s;
await page.waitForSelector('.next-session-actions .primary, .live-session button');
await page.evaluate(() => ([...document.querySelectorAll('.live-session button')].find((b) => /Resume/.test(b.textContent)) ?? document.querySelector('.next-session-actions .primary')).click());
await page.waitForSelector('.workout-browser .add-set-button', { timeout: 30000 }); await page.waitForTimeout(1000);
await page.evaluate(() => [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent))?.click());
await page.waitForSelector('.exercise-picker .exercise-option'); await page.waitForTimeout(800);
for (const w of widths.split(',')) { await page.setViewportSize({ width: +w, height: 700 }); await page.waitForTimeout(200);
  console.log(w, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('.exercise-filter-selects select')].map((el) => { const st = getComputedStyle(el); const out = {}; for (const o of [...el.options].map((o) => o.textContent)) { const c = document.createElement('select'); c.className = el.className; for (const k of ['fontSize', 'fontWeight', 'fontFamily', 'padding', 'border', 'letterSpacing', 'appearance']) c.style[k] = st[k]; c.style.width = 'max-content'; c.style.minWidth = '0'; c.style.position = 'fixed'; c.append(new Option(o)); document.body.append(c); out[o] = Math.ceil(c.getBoundingClientRect().width); c.remove(); } const have = Math.floor(el.getBoundingClientRect().width); return { have, first: [el.options[0].textContent, Object.values(out)[0]], cut: Object.entries(out).filter(([, n]) => n > have).map(([k, n]) => `${k} ${n}`) }; }))));
}
await s.close();

// node proto.mjs port account widths layouts text out
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
const [port, account, widths, layouts, text = '100', out = 'proto/shots'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const css = (f) => readFileSync(`proto/${f}.css`, 'utf8');
const s = await open({ port, account, device: '390x844' }); const { page } = s;
await page.waitForSelector('.next-session-actions .primary, .live-session button');
await page.evaluate(() => ([...document.querySelectorAll('.live-session button')].find((b) => /Resume/.test(b.textContent)) ?? document.querySelector('.next-session-actions .primary')).click());
await page.waitForSelector('.workout-browser .add-set-button', { timeout: 30000 }); await page.waitForTimeout(800);
await page.evaluate(() => [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent))?.click());
await page.waitForSelector('.exercise-picker .exercise-option'); await page.waitForTimeout(1500);
await page.evaluate((t) => { const e = document.createElement('style'); e.id = 'proto'; document.head.append(e); if (t !== '100') document.head.insertAdjacentHTML('beforeend', `<style>html{font-size:${t}% !important}</style>`); }, text);
for (const i of [0, 2]) await page.locator('.exercise-option-select').nth(i).evaluate((e) => e.click());
await page.waitForTimeout(400);
for (const l of layouts.split(',')) {
  await page.evaluate(([l, c]) => { document.getElementById('proto').textContent = c; const add = document.querySelector('.add-selected-button'); add.dataset.was ??= add.innerHTML; add.innerHTML = l === 'now' ? add.dataset.was : 'Add 2 exercises'; const f = document.querySelector('.exercise-filter-selects'), plus = document.querySelector('.create-exercise-trigger'), w = document.querySelector('.exercise-search-wrap'); }, [l, l === 'now' ? '' : css('common') + css(l)]);
  for (const w of widths.split(',')) { const [width, height] = w.split('x').map(Number); await page.setViewportSize({ width, height }); await page.waitForTimeout(350);
    await page.screenshot({ path: `${out}/${l}-${w}-t${text}.png` });
    console.log(l, w, JSON.stringify(await page.evaluate(() => { const rows = [...document.querySelectorAll('.exercise-option')]; const lines = (e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.bottom / 6))).size; }; const c = {}; for (const r of rows) { const n = lines(r.querySelector('strong')); c[n] = (c[n] ?? 0) + 1; } const h = rows.map((r) => r.getBoundingClientRect().height); return { names: c, avg: Math.round(h.reduce((a, b) => a + b) / h.length), max: Math.round(Math.max(...h)) }; }))); }
}
await s.close();

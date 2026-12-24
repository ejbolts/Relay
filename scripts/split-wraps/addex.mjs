import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const s = await start(8283, 'sample-edge', 'light', '320x844', '100', 5000); const { page } = s; const ed = await editor(page);
// As the wrap check does it: volume sheet first, closed with Escape, then Add exercise.
await ed.locator('.split-volume-row').first().click(); await page.waitForTimeout(700); console.log('sheet', await page.locator('dialog[open]').count());
await page.keyboard.press('Escape'); await page.waitForTimeout(700); console.log('after Escape', await page.locator('dialog[open]').count());
await ed.locator('.is-open .routine-add-exercise').click(); const t0 = Date.now();
await ed.locator('.routine-exercise-search').waitFor(); 
for (let i = 0; i < 12; i++) { const n = await ed.locator('.routine-exercise-search-results button').count(); if (n) { console.log('results', n, 'after', Date.now() - t0, 'ms'); break; } await page.waitForTimeout(500); }
for (const w of [320, 344, 360, 390, 412, 440]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(250);
  console.log(w, JSON.stringify(await ed.evaluate((d) => { const lines = (n) => { const q = document.createRange(); q.selectNodeContents(n); return new Set([...q.getClientRects()].map((c) => Math.round(c.top))).size; }; const names = [...d.querySelectorAll('.routine-exercise-search-results button strong')].map((n) => [n.textContent, lines(n)]); const e = d.querySelector('.routine-editor'); return { items: names.length, two: names.filter((x) => x[1] === 2).length, three: names.filter((x) => x[1] > 2).map((x) => x[0].slice(0, 40)), side: e.scrollWidth - e.clientWidth, volTwo: [...d.querySelectorAll('.split-volume-name')].filter((n) => lines(n) > 1).length }; }))); if (w === 320) await page.screenshot({ path: '/tmp/relay-review/split-wraps/fix/addex.png' }); }
await s.close();

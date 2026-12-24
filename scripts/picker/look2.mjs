// node look2.mjs port out account sizes states [text] [theme]   states: open,search,filter,selected,keyboard,none
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync } from 'node:fs';
const [port, out, account, sizes, states, text = '100', theme = 'light'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const first = sizes.split(',')[0]; const s = await open({ port, account, device: first, context: { colorScheme: theme } }); const { page } = s;
if (text !== '100') await page.evaluate((t) => document.head.insertAdjacentHTML('beforeend', `<style>html{font-size:${t}% !important}</style>`), text);
await page.waitForSelector('.next-session-actions .primary, .live-session button');
await page.evaluate(() => ([...document.querySelectorAll('.live-session button')].find((b) => /Resume/.test(b.textContent)) ?? document.querySelector('.next-session-actions .primary')).click());
await page.waitForSelector('.workout-browser .add-set-button, .workout-browser [class*="add"]', { timeout: 30000 }); await page.waitForTimeout(1200);
const click = (sel, n = 0) => page.evaluate(([sel, n]) => document.querySelectorAll(sel)[n]?.click(), [sel, n]);
for (const size of sizes.split(',')) {
  const [width, height] = size.split('x').map(Number); await page.setViewportSize({ width, height }); await page.waitForTimeout(300);
  await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /Close Weekly review/i.test(x.getAttribute('aria-label') ?? ''))?.click()); await page.waitForTimeout(500);
  await page.evaluate(() => [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent))?.click());
  await page.waitForSelector('.exercise-picker .exercise-option'); await page.waitForTimeout(1400); await page.evaluate(() => document.activeElement?.blur?.());
  for (const state of states.split(',')) {
    const search = page.locator('.exercise-search');
    if (state === 'search') { await search.fill('press'); await page.waitForTimeout(500); }
    if (state === 'filter') { await page.selectOption('.exercise-picker select[aria-label="Body part"]', 'lower'); await page.selectOption('.exercise-picker select[aria-label="Equipment"]', { label: 'Smith machine' }).catch(() => {}); await page.waitForTimeout(400); }
    if (state === 'selected') { await click('.exercise-option-select', 0); await click('.exercise-option-select', 2); }
    if (state === 'machines') { await click('.exercise-option.has-machines .exercise-option-select'); await page.waitForTimeout(700); }
    if (state === 'keyboard') { await page.setViewportSize({ width, height: height - (height < 600 ? 230 : 320) }); }
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/pick-${state}-${account.slice(7)}-${size}${text !== '100' ? `-t${text}` : ''}${theme === 'dark' ? '-dark' : ''}.png` });
    const r = await page.evaluate(() => {
      const d = document.querySelector('.exercise-picker'), l = d.querySelector('.exercise-list'); const rows = [...l.querySelectorAll('.exercise-option')];
      const lines = (e) => { const g = document.createRange(); g.selectNodeContents(e); const t = [...g.getClientRects()].map((x) => x.top).sort((a, b) => a - b); let n = 0, last = -99; for (const y of t) if (y - last > 8) { n++; last = y; } return n; };
      const names = {}; let cutNames = 0, cutTags = 0, alone = 0; for (const r of rows) { const e = r.querySelector('strong'); const n = lines(e); names[n] = (names[n] ?? 0) + 1; if (e.scrollHeight > e.clientHeight + 2 && getComputedStyle(e).overflow === 'hidden') cutNames++; for (const t of r.querySelectorAll('em')) if (t.scrollWidth > t.clientWidth + 1 && getComputedStyle(t).overflow === 'hidden') cutTags++; }
      const h = rows.map((r) => r.getBoundingClientRect().height); const text = (el) => { const c = document.createElement('canvas').getContext('2d'); const st = getComputedStyle(el); c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; const w = c.measureText(el.selectedOptions[0].textContent).width; return `${el.selectedOptions[0].textContent.trim()} ${Math.round(w)}/${Math.round(el.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight))}`; };
      const small = [...d.querySelectorAll('button, select')].filter((b) => b.checkVisibility() && !b.closest('.exercise-machine-accordion')).map((b) => b.getBoundingClientRect()).filter((b) => b.width && (b.width < 43.5 || b.height < 43.5)).length;
      return { list: Math.round(l.clientHeight), rowsSeen: +(l.clientHeight / (h.reduce((a, b) => a + b, 0) / h.length)).toFixed(1), names, avg: Math.round(h.reduce((a, b) => a + b, 0) / h.length), max: Math.round(Math.max(...h)), cutNames, cutTags, selects: [...d.querySelectorAll('.exercise-filter-selects select')].map(text), vs: d.scrollHeight - d.clientHeight, act: [...d.querySelectorAll('.exercise-picker-actions button')].map((b) => Math.round(b.getBoundingClientRect().height)), dot: rows.reduce((n, r) => { const em = [...r.querySelectorAll('.exercise-option-tags em')]; const box = r.querySelector('.exercise-option-copy').getBoundingClientRect(); let top = -99; for (const e of em) { const b = e.getBoundingClientRect(); const first = b.top > top + 6; top = b.top; if (first && b.left + parseFloat(getComputedStyle(e).paddingLeft) > box.left + 1.5) n++; if (first && b.left + 9 > box.left) n++; if (e.getClientRects().length > 1) n++; } return n; }, 0), over: [d.scrollWidth - d.clientWidth, l.scrollWidth - l.clientWidth, document.documentElement.scrollWidth - innerWidth], small };
    });
    console.log(size, state, JSON.stringify(r));
    if (state === 'search') { await search.fill(''); await page.waitForFunction(() => document.querySelectorAll('.exercise-picker .exercise-option').length > 60); await page.waitForTimeout(500); await page.evaluate(() => document.activeElement?.blur?.()); }
    if (state === 'filter') { await page.selectOption('.exercise-picker select[aria-label="Body part"]', 'all'); await page.selectOption('.exercise-picker select[aria-label="Equipment"]', ''); await page.waitForTimeout(300); }
  }
  await click('.exercise-picker .popup-dialog-close'); await page.waitForFunction(() => !document.querySelector('.exercise-picker')); await page.waitForTimeout(300);
}
if (s.problems.length) console.log('PROBLEMS', s.problems); await s.close();

// Which rows are chosen, and are they marked? With and without waiting for the list after a search is cleared.
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port] = process.argv.slice(2); const s = await open({ port, account: 'sample-regular', device: '390x844' }); const { page } = s;
await page.waitForSelector('.next-session-actions .primary, .live-session button');
await page.evaluate(() => ([...document.querySelectorAll('.live-session button')].find((b) => /Resume/.test(b.textContent)) ?? document.querySelector('.next-session-actions .primary')).click());
await page.waitForSelector('.workout-browser .add-set-button', { timeout: 30000 }); await page.waitForTimeout(900);
for (const [label, search, settle] of [['no search', false, 0], ['search cleared, clicked 300 ms later', true, 300], ['search cleared, clicked at once', true, 0], ['search cleared, clicked once the list is back', true, -1]]) {
  await page.evaluate(() => [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent))?.click());
  await page.waitForFunction(() => document.querySelectorAll('.exercise-picker .exercise-option').length > 60, null, { timeout: 30000 });
  if (search) { await page.locator('.exercise-search').fill('press'); await page.waitForTimeout(1500); await page.locator('.exercise-search').fill(''); if (settle > 0) await page.waitForTimeout(settle); if (settle < 0) await page.waitForFunction(() => document.querySelectorAll('.exercise-picker .exercise-option').length > 60); }
  const clicked = await page.evaluate(() => [0, 2].map((n) => { const b = document.querySelectorAll('.exercise-option-select')[n]; const t = b.querySelector('strong').textContent; b.click(); return t; }));
  await page.waitForTimeout(1500);
  console.log(label, JSON.stringify(await page.evaluate((clicked) => { const rows = [...document.querySelectorAll('.exercise-option')]; const on = rows.filter((r) => r.querySelector('.exercise-option-select').getAttribute('aria-pressed') === 'true'); return { clicked, pressed: on.map((r) => `${r.querySelector('strong').textContent} (row ${rows.indexOf(r) + 1}, class ${/selected/.test(r.className)}, bg ${getComputedStyle(r).backgroundColor})`), button: [...document.querySelectorAll('.exercise-picker-actions button')].at(-1)?.textContent, rows: rows.length }; }, clicked)));
  await page.evaluate(() => document.querySelector('.exercise-picker .popup-dialog-close').click()); await page.waitForFunction(() => !document.querySelector('.exercise-picker')); await page.waitForTimeout(400);
}
await s.close();

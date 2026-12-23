// node look.mjs port outdir account widths(WxH,..) states(open,search,selected,filter) [text] [dark]
import { open, DEVICES } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync } from 'node:fs';
const [port, out, account, widths, states, text = '100', theme = 'light', css = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const S = states.split(',');
export async function toLogger(page) {
  await page.waitForSelector('.next-session-actions .primary, .live-session button', { timeout: 40000 });
  const live = page.locator('.live-session button', { hasText: 'Resume' }).first();
  if (await live.count()) await live.evaluate((e) => e.click());
  else await page.locator('.next-session-actions .primary').first().evaluate((e) => e.click());
  await page.waitForSelector('.workout-browser .add-set-button, .workout-browser .add-exercise-button, .workout-browser button', { timeout: 40000 });
  await page.waitForTimeout(800);
}
const byWidth = new Map();
for (const size of widths.split(',')) {
  const s = await open({ port, account, device: size, context: { colorScheme: theme } });
  const { page } = s;
  if (text !== '100') await page.addStyleTag({ content: `html{font-size:${text}% !important;-webkit-text-size-adjust:${text}% !important;text-size-adjust:${text}% !important}` });
  if (css) await page.addStyleTag({ path: css });
  await toLogger(page);
  const openPicker = async () => {
    await page.evaluate(() => [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent))?.click());
    await page.waitForSelector('.exercise-picker .exercise-option');
    await page.waitForTimeout(1300);
  };
  await openPicker();
  for (const state of S) {
    if (state === 'search') await page.locator('.exercise-search').fill('press');
    if (state === 'selected' || state === 'selected3') {
      await page.locator('.exercise-search').fill('');
      await page.waitForTimeout(500);
      for (let i = 0; i < (state === 'selected' ? 2 : 3); i++) { const b = page.locator('.exercise-option-select[aria-pressed="false"]').nth(i); await b.evaluate((e) => e.click()); }
    }
    if (state === 'filter') { await page.locator('.exercise-search').fill(''); await page.locator('select[aria-label="Body part"]').selectOption({ index: 3 }); await page.locator('select[aria-label="Equipment"]').selectOption('Resistance band'); }
    await page.waitForTimeout(500);
    await page.evaluate(() => { document.activeElement?.blur?.(); });
    await page.screenshot({ path: `${out}/pick-${state}-${account.slice(7)}-${size}${text !== '100' ? `-t${text}` : ''}${theme === 'dark' ? '-dark' : ''}.png` });
    const over = await page.evaluate(() => { const d = document.querySelector('.exercise-picker'); const l = d.querySelector('.exercise-list'); return [d.scrollWidth - d.clientWidth, l.scrollWidth - l.clientWidth, document.documentElement.scrollWidth - innerWidth]; });
    if (over.some((x) => x > 0)) console.log('OVERFLOW', size, state, over);
  }
  if (s.problems.length) console.log(size, s.problems);
  await s.close();
}
console.log('done');

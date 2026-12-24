// node media-top.mjs <port> <before|after> <device> <account> [scheme] : the editor's top with Weekly volume, and a day with two workout types
import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const [port, state, device, account, scheme = 'light'] = process.argv.slice(2);
const dark = scheme === 'dark' ? '-dark' : '', who = account === 'sample-regular' ? '' : `-${account.slice(7)}`;
const shot = (name) => page.screenshot({ path: `/tmp/relay-review/media/split-wraps/${name}-${state}${dark}${who}-${device}.png` });
const s = await start(port, account, scheme, device, '100', 6000); const { page } = s;
try {
  const ed = await editor(page); await page.evaluate(() => document.activeElement?.blur());
  await page.waitForTimeout(500); await shot('split-editor-top');
  await ed.locator('.is-open .routine-day-add-type').evaluate((e) => e.click()); await page.waitForTimeout(400);
  await ed.locator('.is-open .routine-day-tools').evaluate((e) => { const d = e.closest('dialog'); const y = e.getBoundingClientRect().top - 190; [d, ...d.querySelectorAll('*')].find((n) => n.scrollHeight > n.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(n).overflowY))?.scrollBy(0, y); });
  await page.waitForTimeout(400); await shot('split-editor-two-types');
  console.log(state, device, account, scheme, 'ok', JSON.stringify(s.problems));
} catch (e) { console.log(state, device, account, scheme, 'FAILED', e.message.split('\n')[0]); }
await s.close();

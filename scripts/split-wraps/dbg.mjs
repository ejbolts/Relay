import { start, editor } from '/tmp/relay-review/review-split-wraps/lib.mjs';
const s = await start(8283, 'sample-regular', 'light', '320x844', '100', 5000); const { page } = s; const ed = await editor(page);
console.log(await ed.locator('.is-open').count(), await ed.locator('.is-open .routine-day-add-type').count(), await ed.locator('.is-open .routine-day-extra').count(), await ed.locator('.is-open .routine-day-type').count());
await ed.locator('.is-open .routine-day-add-type').first().evaluate((e) => e.click()); await page.waitForTimeout(400);
console.log(await ed.locator('.is-open').count(), await ed.locator('.is-open .routine-day-add-type').count(), await ed.locator('.is-open .routine-day-extra').count(), await ed.locator('.is-open .routine-day-type').count());
await page.screenshot({ path: '/tmp/relay-review/split-wraps/fix/dbg.png' });
await s.close();

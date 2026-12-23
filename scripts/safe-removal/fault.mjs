// The fault: remove one of a superset's exercises, then finish. node fault.mjs <port> <tag> [offline] [trio]
import { go, logger, cards, draft, brief, menu, tick, group, finish } from './lib.mjs';
const [port, tag, ...flags] = process.argv.slice(2);
const offline = flags.includes('offline'), trio = flags.includes('trio');
const r = await go({ port: +port }); const { page } = r;
await logger(page);
console.log('exercises', await cards(page).locator('h3,h2').allInnerTexts().then((x) => x.slice(0, 6)));
await group(page, 0, trio ? [0, 1] : [0]);
await tick(page, 0, 0);
console.log('grouped', brief(await draft(page)));
if (offline) { await r.context.setOffline(true); await page.waitForTimeout(500); }
const rm = async (i) => {
  await menu(page, i, 'Remove exercise');
  const q = page.locator('dialog[open]');
  if (await q.count()) { console.log('question:', (await q.last().innerText()).replace(/\n+/g, ' | ')); await q.last().locator('button', { hasText: /^Remove$/ }).evaluate((e) => e.click()); await page.waitForTimeout(400); }
  console.log('toast:', (await page.locator('.toast').allInnerTexts()).join(' // ').replace(/\n+/g, ' | '));
};
await rm(1); if (trio) await rm(1);
await page.waitForTimeout(600);
console.log('after remove', brief(await draft(page)), 'label', await cards(page).nth(0).innerText().then((t) => t.match(/.*(Superset|Tri-set).*/)?.[0] ?? 'no superset label'));
await finish(page);
await page.waitForTimeout(3500);
await page.screenshot({ path: `${tag}-finish1.png` });
if (offline) {
  console.log('offline: draft/queue', await page.evaluate(() => Object.keys(localStorage).filter((k) => /workout/.test(k)).map((k) => `${k}:${localStorage.getItem(k)?.length}`)));
  await r.context.setOffline(false); await page.waitForTimeout(12000);
  await page.screenshot({ path: `${tag}-finish2.png` });
} else await page.waitForTimeout(6000);
await page.screenshot({ path: `${tag}-finish3.png` });
console.log('saves', JSON.stringify(r.saves));
console.log('text', (await page.locator('body').innerText()).match(/[^\n]*(superset must|not saved|couldn.t save|Could not|refused|waiting)[^\n]*/gi)?.slice(0, 5));
console.log('problems', r.problems.slice(0, 5));
await r.close();

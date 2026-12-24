// The save of the removal reaches the server, its answer is lost (weak signal). Undo is tapped. Does the exercise stay?
import { go, reset, logger, cards, draft, brief, removeFast, tick, group, undoWhen, tap, toastText, menu, names, finish } from './lib.mjs';
const [port, what = 'remove'] = process.argv.slice(2);
await reset(+port);
const r = await go({ port: +port }); const { page } = r;
let lose = 0; const log = [];
await page.route(/\/api\/active-workout$/, async (route) => {
  const q = route.request();
  if (q.method() !== 'PUT') return route.continue();
  const answer = await route.fetch();
  const j = await answer.json();
  const b = q.postDataJSON(); const ex = (d) => JSON.stringify(d?.movements.map((m) => [m.exerciseId, m.sets.length]));
  if (lose > 0 && ex(b.base) !== ex(b.draft)) { lose -= 1; log.push(`PUT rev ${q.postDataJSON().revision} stored as ${j.revision}, answer LOST`); await route.abort('timedout'); await page.evaluate(() => { window.__lost = true; }); return; }
  log.push(`PUT rev ${q.postDataJSON().revision} -> ${j.revision} conflict ${j.conflict}: sent ${brief(q.postDataJSON().draft)} | got ${brief(j.draft)}`);
  await route.fulfill({ response: answer });
});
await logger(page); await group(page, 0, [0]); await tick(page, 0, 0); await tick(page, 0, 1);
await page.waitForTimeout(3000);
console.log('start      ', brief(await draft(page)));
lose = 1; log.length = 0;
let how;
if (what === 'remove') how = await removeFast(page, 0);
if (what === 'swap') { await menu(page, 0, /Swap/); await page.locator('.exercise-swap-option').first().evaluate((e) => e.click()); }
if (what === 'set') { await cards(page).nth(0).locator('button[aria-label="Edit weight for set 1"]').evaluate((e) => e.click()); await page.locator('button[aria-label="Delete set 1"]').first().evaluate((e) => e.click()); }
const undone = await undoWhen(page, 'window.__lost');
await page.waitForTimeout(400);
console.log(how ?? '', '| Undo', undone, '| straight after', brief(await draft(page)));
await page.screenshot({ path: `${import.meta.dirname}/lost-${what}-${port}-1-undone.png` });
await page.waitForTimeout(12000);
console.log('12 s later ', brief(await draft(page)), (await names(page)).slice(0, 3));
await page.screenshot({ path: `${import.meta.dirname}/lost-${what}-${port}-2-later.png` });
console.log(log.join('\n')); console.log('toast now:', await toastText(page) || 'none');
await r.close();

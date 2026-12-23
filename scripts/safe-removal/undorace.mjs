// Is a lost Undo the script's or the app's? One click inside the page per try, with the live sync's answers delayed or not.
import { go, logger, cards, draft, brief, menu, press, clearDialogs } from './lib.mjs';
import { reset } from './reset.mjs';
const port = +process.argv[2];
await reset(port, 'sample-regular');
const r = await go({ port }); const { page } = r;
let hold = 0; let puts = 0;
await page.route(/\/api\/active-workout/, async (route) => {
  if (route.request().method() !== 'PUT') return route.continue();
  puts += 1; const answer = await route.fetch().catch(() => null); if (!answer) return route.abort();
  if (hold) await new Promise((done) => setTimeout(done, hold));
  await route.fulfill({ response: answer }).catch(() => {});
});
await logger(page); await clearDialogs(page, 500);
const undoNow = () => page.evaluate(() => { const b = [...document.querySelectorAll('.toast button')].find((x) => x.textContent === 'Undo'); if (!b) return 'toast gone'; b.click(); return b.isConnected ? 'clicked' : 'detached'; });
let set = 0;
for (const delay of [0, 2500]) for (const wait of [0, 800, 1600, 2400, 3200]) {
  hold = delay; const from = puts; const n = await cards(page).count();
  await menu(page, 0, 'Remove exercise');
  const q = page.locator('dialog[open]'); if (await q.count()) await press(page, q.last().locator('button', { hasText: /^Remove$/ }), 0);
  await page.locator('.toast').waitFor();
  const mid = await cards(page).count();
  await page.waitForTimeout(wait);
  const how = await undoNow();
  await page.waitForTimeout(1200); const soon = await cards(page).count();
  await page.waitForTimeout(6000); const later = await cards(page).count();
  console.log(`answers held ${delay} ms, undo after ${wait} ms: ${how}; cards ${n} -> ${mid} -> ${soon} -> ${later} later, puts ${puts - from}`);
  if (later < n) { console.log('  LOST', brief(await draft(page))); if (later < 3) break; }
}
console.log('problems', r.problems.slice(0, 5)); await r.close();

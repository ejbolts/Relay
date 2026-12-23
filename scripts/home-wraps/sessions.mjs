// node sessions.mjs port account size out : open a long session, scroll, open the next; where does it land?
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { clearDialogs } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-screens.mjs';
const [,, port, account, size, out] = process.argv; const [w,h]=size.split('x').map(Number);
const s = await open({ port:+port, account, device:'390x844', context:{deviceScaleFactor:2, viewport:{width:w,height:h}} }); const { page } = s;
await page.reload(); await page.locator('.app-tab').first().waitFor(); await dismissPrompts(page, 2500); await clearDialogs(page, 900); await clearDialogs(page, 700);
await page.locator('.app-tab:visible').filter({hasText:'Training'}).evaluate(e=>e.click()); await page.waitForTimeout(2000); await clearDialogs(page, 900);
for (const anchoring of [true,false]) {
  if (!anchoring) await page.addStyleTag({content:'*{overflow-anchor:none!important}'}); // as Safari, which has no scroll anchoring
  const sums = page.locator('.history-card-summary:visible'); await sums.nth(1).waitFor();
  if (await page.locator('.history-card.open').count()) { await page.locator('.history-card.open .history-card-summary').first().evaluate(e=>e.click()); await page.waitForTimeout(300); }
  const top=(i)=>sums.nth(i).evaluate(e=>Math.round(e.getBoundingClientRect().top));
  await sums.nth(0).evaluate(e=>e.click()); await page.waitForTimeout(500);
  const tall = await page.locator('.history-card.open').first().evaluate(e=>e.offsetHeight);
  await sums.nth(1).evaluate(e=>window.scrollBy({top:e.getBoundingClientRect().top-300,behavior:'instant'})); await page.waitForTimeout(300);
  const before=await top(1); const box=await sums.nth(1).boundingBox(); await page.mouse.click(box.x+80,box.y+20); await page.waitForTimeout(600);
  console.log(`anchoring ${anchoring}: open session ${tall}px; tapped row at ${before} -> ${await top(1)}`);
  await page.screenshot({path:`${out}-${anchoring?'chrome':'safari'}.png`});
  // close it with its top just above the screen
  await sums.nth(1).evaluate(e=>window.scrollBy({top:e.getBoundingClientRect().top+25,behavior:'instant'})); await page.waitForTimeout(200);
  const b2=await top(1); await sums.nth(1).evaluate(e=>e.click()); await page.waitForTimeout(400); console.log(`   closed with its top at ${b2} -> ${await top(1)}`);
}
console.log(s.problems.slice(0,3)); await s.close();

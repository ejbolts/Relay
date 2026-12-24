// Before/after pictures: node media.mjs port before|after size
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, when, sizes] = process.argv.slice(2); const M = '/tmp/relay-review/media/live-rings';
for (const size of sizes.split(',')) {
  const p = await open({ port, account: 'sample-regular', device: size }); const { page } = p;
  await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
  const at = (t) => page.evaluate((t) => { for (const a of document.getAnimations()) { if (a.effect?.getTiming().iterations !== Infinity) { a.finish(); continue; } a.pause(); a.currentTime = t; } }, t);
  const play = () => page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
  await page.waitForTimeout(3000);
  await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
  await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(2500);
  await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(2000);
  await page.evaluate(() => { const e = document.querySelector('.week-card'); scrollTo({ top: e.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }); }); await page.waitForTimeout(900);
  await at(550); await page.waitForTimeout(100); await page.screenshot({ path: `${M}/home-week-ring-${when}-${size}.png` });
  await play(); await page.evaluate(() => document.querySelector('.week-card-switch').click()); await page.waitForTimeout(1300);
  await at(550); await page.waitForTimeout(100); await page.screenshot({ path: `${M}/home-calendar-ring-${when}-${size}.png` });
  await play(); await page.evaluate(() => document.querySelector('.week-card-switch').click()); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('.app-tab-start.live').click()); await page.waitForTimeout(1500);
  if (await page.evaluate(() => { const b = [...document.querySelectorAll('.live-workout-sheet button')].find((x) => /^Complete set/.test(x.getAttribute('aria-label') ?? '')); b?.click(); return !!b; })) {
    await page.waitForTimeout(1500);
    for (let i = 0; i < 3; i++) { await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Take 30 seconds/.test(x.getAttribute('aria-label') ?? ''))?.click()); await page.waitForTimeout(400); }
    await page.waitForSelector('.rest-done-bell', { timeout: 60000 }).catch(() => console.log('no bell')); await page.waitForTimeout(500);
    await page.evaluate(() => document.activeElement?.blur()); await at(200); await page.waitForTimeout(100); await page.screenshot({ path: `${M}/workout-rest-done-${when}-${size}.png` });
  }
  console.log(when, size, p.problems.slice(0, 3)); await p.close();
}

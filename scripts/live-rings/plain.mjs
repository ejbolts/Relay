// Today without a ring: node plain.mjs port tag sizes themes
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag, sizes, themes = 'light'] = process.argv.slice(2);
const THEME = { light: {}, dark: { mode: 'dark', style: 'default' }, oled: { mode: 'dark', style: 'oled' }, stained: { mode: 'dark', style: 'stained' }, stainedlight: { mode: 'light', light: 'stained' } };
let browser;
for (const s of sizes.split(',')) {
  const p = await open({ port, account: 'sample-regular', device: s, browser, context: { colorScheme: 'light' } }); const { page } = p; browser ??= p.browser;
  await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
  await page.waitForSelector('.week-card-switch'); await page.waitForTimeout(1500);
  await page.evaluate(() => { if (/calendar/i.test(document.querySelector('.week-card-switch').getAttribute('aria-label'))) document.querySelector('.week-card-switch').click(); }); await page.waitForTimeout(1200);
  for (let i = 0; i < 8; i++) { const more = await page.evaluate(() => { const b = document.querySelector('.week-card .category-legend button[aria-pressed=true]'); b?.click(); return !!b; }); if (!more) break; await page.waitForTimeout(250); }
  const sel = '.week-card .calendar-day.today';
  await page.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center', behavior: 'instant' }), sel); await page.waitForTimeout(600);
  for (const theme of themes.split(',')) {
    await page.evaluate((t) => { const r = document.documentElement; const light = !t.mode || t.mode === 'light'; r.dataset.colourMode = light ? 'light' : 'dark'; r.dataset.darkStyle = t.style ?? 'default'; r.dataset.lightStyle = t.light ?? 'default'; }, THEME[theme]); await page.waitForTimeout(350);
    for (const t of [0, 100, 500, 1000, 1500, 2300]) {
      await page.evaluate((t) => { for (const a of document.getAnimations()) { if (a.effect?.getTiming().iterations !== Infinity) { a.finish(); continue; } a.pause(); a.currentTime = t; } }, t); await page.waitForTimeout(60);
      const r = await page.evaluate((s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, c: e.className, sw: document.documentElement.scrollWidth, r: [...e.querySelectorAll('.outline-ripple')].map((q) => q.style.cssText) }; }, sel);
      if (!t) console.log(tag, s, theme, JSON.stringify(r));
      await page.screenshot({ path: `f/plain-${s}-${theme}-${t}-${tag}.png`, clip: { x: r.x - 16, y: r.y - 16, width: r.w + 32, height: r.h + 32 } });
    }
  }
  console.log(tag, s, p.problems.slice(0, 3)); await p.context.close();
}
await browser.close();

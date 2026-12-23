// A friend working out: node presence.mjs port tag size themes
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag, size, themes = 'light'] = process.argv.slice(2);
const friend = await open({ port, account: 'sample-heavy', device: '390x844' });
await friend.page.waitForTimeout(1500);
await friend.page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await friend.page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await friend.page.waitForTimeout(5000);
const THEME = { light: {}, dark: { mode: 'dark', style: 'default' }, oled: { mode: 'dark', style: 'oled' }, stained: { mode: 'dark', style: 'stained' }, stainedlight: { mode: 'light', light: 'stained' } };
for (const s of size.split(',')) {
  const p = await open({ port, account: 'sample-regular', device: s, browser: friend.browser, context: { colorScheme: 'light' } }); const { page } = p;
  await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
  await page.waitForSelector('.presence-dot.workout', { state: 'attached', timeout: 20000 }).catch(() => console.log('no dot'));
  await page.evaluate(() => document.querySelector('.presence-dot.workout')?.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(800);
  for (const theme of themes.split(',')) {
    await page.evaluate((t) => { const r = document.documentElement; const light = !t.mode || t.mode === 'light'; r.dataset.colourMode = light ? 'light' : 'dark'; r.dataset.darkStyle = t.style ?? 'default'; r.dataset.lightStyle = t.light ?? 'default'; }, THEME[theme]); await page.waitForTimeout(350);
    for (const t of [0, 100, 500, 1000, 1500, 1750]) {
      await page.evaluate((t) => { for (const a of document.getAnimations()) { if (a.effect?.getTiming().iterations !== Infinity) { a.finish(); continue; } a.pause(); a.currentTime = t; } }, t); await page.waitForTimeout(60);
      const r = await page.evaluate(() => { const b = document.querySelector('.presence-dot.workout').getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, sw: document.documentElement.scrollWidth }; });
      if (!t) console.log(tag, s, theme, JSON.stringify(r));
      await page.screenshot({ path: `f/presence-${s}-${theme}-${t}-${tag}.png`, clip: { x: r.x - 34, y: r.y - 30, width: 64, height: 60 } });
    }
  }
  console.log(tag, s, p.problems.slice(0, 3)); await p.context.close();
}
await friend.close();

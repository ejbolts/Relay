// The bell after a rest, on the workout and on the tab bar: node bell.mjs port tag size themes
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync } from 'node:fs';
const [port, tag, size, themes = 'light', account = 'sample-regular'] = process.argv.slice(2);
mkdirSync('f', { recursive: true });
const THEME = { light: {}, dark: { mode: 'dark', style: 'default' }, oled: { mode: 'dark', style: 'oled' }, stained: { mode: 'dark', style: 'stained' }, stainedlight: { mode: 'light', light: 'stained' } };
const p = await open({ port, account, device: size, context: { colorScheme: 'light' } }); const { page } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
const paint = (theme) => page.evaluate((t) => { const r = document.documentElement; const light = !t.mode || t.mode === 'light'; r.dataset.colourMode = light ? 'light' : 'dark'; r.dataset.darkStyle = t.style ?? 'default'; r.dataset.lightStyle = t.light ?? 'default'; }, THEME[theme]);
const press = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') ?? x.textContent).includes(l) && x.checkVisibility()); b?.click(); return !!b; }, label);
await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(2500);
if (!(await page.evaluate(() => !!document.querySelector('.rest-done-bell')))) {
  const ticked = await page.evaluate(() => { const b = [...document.querySelectorAll('.live-workout-sheet button')].find((x) => /^(Complete|Mark|Tick|Log).*set|set.*(complete|done)/i.test(x.getAttribute('aria-label') ?? '')); b?.click(); return b?.getAttribute('aria-label'); });
  console.log('ticked', ticked); await page.waitForTimeout(1500);
  for (let i = 0; i < 3 && (await press('Take 30 seconds off')); i++) await page.waitForTimeout(400);
}
await page.waitForSelector('.rest-done-bell', { timeout: 60000 }).catch(async () => { await page.screenshot({ path: `bell-fail-${tag}.png` }); });
const at = (t) => page.evaluate((t) => { for (const a of document.getAnimations()) { if (a.effect?.getTiming().iterations !== Infinity) { a.finish(); continue; } a.pause(); a.currentTime = t; } }, t);
const snap = async (name, sel, margin) => { for (const theme of themes.split(',')) { await paint(theme); await page.waitForTimeout(350); for (const t of [0, 100, 300, 500, 800, 890]) { await at(t); await page.waitForTimeout(60); const r = await page.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: [...e.querySelectorAll('.outline-ripple')].map((q) => { const c = q.getBoundingClientRect(); return [c.x - b.x, c.y - b.y, c.width, c.height, q.style.cssText]; }) }; }, sel); if (!r) return console.log(tag, name, 'NOT FOUND'); if (!t && theme === themes.split(',')[0]) console.log(tag, size, name, JSON.stringify(r)); await page.screenshot({ path: `f/${name}-${size}-${theme}-${t}-${tag}.png`, clip: { x: Math.max(0, r.x - margin), y: r.y - margin, width: r.w + 2 * margin, height: Math.min(r.h + 2 * margin, +size.split('x')[1] - r.y + margin) } }); } } await page.evaluate(() => document.getAnimations().forEach((a) => a.play())); };
await snap('notch', '.rest-done-bell', 16);
await page.evaluate(() => document.querySelector('.workout-sheet-grab')?.click()); await page.waitForTimeout(1500);
await snap('bubble', '.app-tab-start.ringing .app-tab-start-bubble', 16);
console.log(tag, size, 'problems', p.problems.slice(0, 3)); await p.close();

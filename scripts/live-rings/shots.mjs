// The rings and dots at fixed times: node shots.mjs port tag size theme[,theme] [account]
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync } from 'node:fs';
const [port, tag, size, themes = 'light', account = 'sample-regular'] = process.argv.slice(2);
mkdirSync('f', { recursive: true });
const THEME = { light: {}, dark: { mode: 'dark', style: 'default' }, oled: { mode: 'dark', style: 'oled' }, stained: { mode: 'dark', style: 'stained' }, stainedlight: { mode: 'light', light: 'stained' } };
const MIX = 'conic-gradient(from -45deg, transparent 0deg 7deg, #8b5cf6 7deg 113deg, transparent 113deg 120deg, transparent 120deg 127deg, #f59e0b 127deg 233deg, transparent 233deg 240deg, transparent 240deg 247deg, #22c55e 247deg 353deg, transparent 353deg 360deg)';
const p = await open({ port, account, device: size, context: { colorScheme: 'light' } }); const { page } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
const paint = (theme) => page.evaluate((t) => { const r = document.documentElement; const light = !t.mode || t.mode === 'light'; r.dataset.colourMode = light ? 'light' : 'dark'; r.dataset.darkStyle = t.style ?? 'default'; r.dataset.lightStyle = t.light ?? 'default'; }, THEME[theme]);
const at = (t) => page.evaluate((t) => { for (const a of document.getAnimations()) { if (a.effect?.getTiming().iterations !== Infinity) { a.finish(); continue; } a.pause(); a.currentTime = t; } }, t);
const play = () => page.evaluate(() => document.getAnimations().forEach((a) => a.play()));
const snap = async (name, sel, margin, times = [0, 100, 500, 1000, 1500, 2300]) => {
  const ok = await page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((e) => e.checkVisibility({ visibilityProperty: true })); e?.scrollIntoView({ block: 'center', behavior: 'instant' }); return !!e; }, sel);
  if (!ok) return console.log(tag, size, name, 'NOT FOUND');
  await page.waitForTimeout(500);
  for (const theme of themes.split(',')) {
    await paint(theme); await page.waitForTimeout(350);
    for (const t of times) {
      await at(t); await page.waitForTimeout(60);
      const r = await page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((e) => e.checkVisibility({ visibilityProperty: true })); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }, sel);
      if (t === times[0] && theme === themes.split(',')[0]) console.log(tag, size, name, r.w.toFixed(2), r.h.toFixed(2));
      await page.screenshot({ path: `f/${name}-${size}-${theme}-${t}-${tag}.png`, clip: { x: Math.max(0, r.x - margin), y: Math.max(0, r.y - margin), width: r.w + 2 * margin, height: r.h + 2 * margin } });
    }
  }
  await play(); await paint('light');
};
const ringColour = (sel, colour) => page.evaluate(([s, c]) => document.querySelectorAll(s).forEach((e) => (c ? e.style.setProperty('--day-ring', c) : 0)), [sel, colour]);
await page.waitForTimeout(2500);
await snap('strip', '.week-strip .calendar-today-ring', 14);
await ringColour('.week-strip .calendar-today-ring', MIX); await snap('stripmix', '.week-strip .calendar-today-ring', 14);
await ringColour('.week-strip .calendar-today-ring', '#22c55e'); await snap('stripgreen', '.week-strip .calendar-today-ring', 14, [500, 1000]);
await snap('presence', '.presence-dot.workout', 14, [0, 100, 500, 1000, 1500, 1700]);
await page.evaluate(() => document.querySelector('.week-card-switch')?.click()); await page.waitForTimeout(1200);
await snap('cal', '.week-card .calendar-day.today', 16);
await ringColour('.week-card .calendar-today-ring', MIX); await snap('calmix', '.week-card .calendar-day.today', 16, [100, 500, 1000]);
await page.evaluate(() => document.querySelectorAll('.week-card .category-legend button[aria-pressed=true]').forEach((b) => b.click())); await page.waitForTimeout(700);
await snap('calplain', '.week-card .calendar-day.today', 16);
await page.evaluate(() => document.querySelectorAll('.week-card .category-legend button[aria-pressed=false]').forEach((b) => b.click())); await page.waitForTimeout(300);
// A live workout
await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 30000 }); await page.waitForTimeout(1500);
const minimise = async () => { await page.evaluate(() => document.querySelector('.workout-sheet-grab')?.click()); await page.waitForTimeout(1500); };
await minimise();
await snap('live', '.app-tab-start .live-dot', 18, [0, 100, 500, 1000, 1500, 1590]);
await snap('callive', '.week-card .calendar-day.today', 16, [100, 500, 1000, 1500]);
await page.evaluate(() => document.querySelector('.week-card-switch')?.click()); await page.waitForTimeout(1200);
await snap('striplive', '.week-strip .calendar-today-ring', 14, [100, 500, 1000, 1500]);
console.log(tag, size, 'problems', p.problems.slice(0, 3)); await p.close();

// Dots, ring and bell with reduced motion: node reduced.mjs port tag system|attribute
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag, how] = process.argv.slice(2);
const friend = await open({ port, account: 'sample-heavy', device: '390x844' });
await friend.page.waitForTimeout(1500);
const start = (page) => page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await start(friend.page); await friend.page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await friend.page.waitForTimeout(4000);
const p = await open({ port, account: 'sample-regular', device: '390x844', browser: friend.browser, context: how === 'system' ? { reducedMotion: 'reduce' } : {} }); const { page } = p;
if (how !== 'system') await page.evaluate(() => document.documentElement.setAttribute('data-reduce-motion', ''));
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
const snap = async (name, sel, m) => { const r = await page.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.checkVisibility({ visibilityProperty: true })); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }, sel); if (!r) return console.log(tag, how, name, 'NOT FOUND'); await page.waitForTimeout(700); const q = await page.evaluate((s) => { const b = [...document.querySelectorAll(s)].find((x) => x.checkVisibility({ visibilityProperty: true })).getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }, sel); await page.screenshot({ path: `f/red-${how}-${name}-${tag}.png`, clip: { x: Math.max(0, q.x - m), y: q.y - m, width: q.width + 2 * m, height: q.height + 2 * m } }); };
await page.waitForSelector('.presence-dot.workout', { state: 'attached', timeout: 20000 }).catch(() => {});
await snap('ring', '.week-strip .calendar-today-ring', 14); await snap('presence', '.presence-dot.workout', 26);
await start(page); await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(2500);
await page.evaluate(() => [...document.querySelectorAll('.live-workout-sheet button')].find((x) => /^Complete set/.test(x.getAttribute('aria-label') ?? ''))?.click()); await page.waitForTimeout(1200);
await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(1000);
await page.evaluate(() => document.querySelector('.app-tab-start.live').click()); await page.waitForTimeout(1000);
for (let i = 0; i < 3; i++) { await page.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Take 30 seconds/.test(x.getAttribute('aria-label') ?? ''))?.click()); await page.waitForTimeout(400); }
await page.waitForSelector('.rest-done-bell', { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(500);
await snap('notch', '.rest-done-bell', 16); await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(1000); await snap('bubble', '.app-tab-start-bubble', 14);
await page.evaluate(() => document.querySelector('.app-tab-start.live').click()); await page.waitForTimeout(1200); await page.evaluate(() => document.querySelector('.rest-done-bell')?.click()); await page.waitForTimeout(800); await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(1000); await snap('live', '.app-tab-start-bubble', 14);
console.log(tag, how, 'running loops', await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getTiming().iterations === Infinity).map((a) => a.animationName).join(' ')), p.problems.slice(0, 3)); await friend.close();

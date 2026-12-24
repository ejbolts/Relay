// Layout at every width: node sweep.mjs port tag account → lay-<tag>-<account>.json (rects of the touched areas)
import { open, DEVICES } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { writeFileSync } from 'node:fs';
const [port, tag, account = 'sample-regular', live = 'live'] = process.argv.slice(2);
const p = await open({ port, account, device: '390x844' }); const { page } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
await page.waitForSelector('.week-card-actions span', { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(2500);
const sizes = [...Array.from({ length: 13 }, (_, i) => [320 + i * 10, 844]), ...Object.keys(DEVICES).map((d) => d.split('x').map(Number))];
const out = {};
const rects = async (screen, sel) => { for (const [w, h] of sizes) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(350);
  out[`${screen} ${w}x${h}`] = await page.evaluate((sel) => { const r = []; for (const root of document.querySelectorAll(sel)) if (root.checkVisibility()) { const o = root.getBoundingClientRect(); for (const e of [root, ...root.querySelectorAll('*')]) { if (e.closest('.outline-ripple')) continue; const b = e.getBoundingClientRect(); r.push(`${e.tagName}.${(e.className.baseVal ?? e.className).toString().split(' ')[0]} ${(b.x - o.x).toFixed(1)} ${(b.y - o.y).toFixed(1)} ${b.width.toFixed(1)} ${b.height.toFixed(1)}`); } } return { over: document.documentElement.scrollWidth - innerWidth, ripples: document.querySelectorAll('.outline-ripple').length, r }; }, sel); } await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(400); };
await rects('Home', '.week-card, .app-tab-bar, .app-tab-start');
await page.evaluate(() => document.querySelector('.week-card-switch')?.click()); await page.waitForTimeout(1200); await rects('Home calendar', '.week-card'); await page.evaluate(() => document.querySelector('.week-card-switch')?.click()); await page.waitForTimeout(800);
await page.evaluate(() => [...document.querySelectorAll('.app-tab-items button')].find((b) => /Training/.test(b.textContent))?.click()); await page.waitForTimeout(12000); await rects('Training', '.calendar-panel');
if (live === 'live') { await page.evaluate(() => [...document.querySelectorAll('.app-tab-items button')].find((b) => /Home/.test(b.textContent))?.click()); await page.waitForTimeout(1500);
  await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
  await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(3000); await page.evaluate(() => document.querySelector('.workout-sheet-grab').click()); await page.waitForTimeout(2000); await rects('Home live', '.week-card, .app-tab-start'); }
writeFileSync(`lay-${tag}-${account}.json`, JSON.stringify(out)); console.log(tag, account, Object.keys(out).length, 'states, sideways scroll at', Object.entries(out).filter(([, v]) => v.over > 0).map(([k]) => k), 'ripples', [...new Set(Object.values(out).map((v) => v.ripples))], p.problems.slice(0, 6)); await p.close();

// Endless animations per screen: node inv.mjs port account
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account] = process.argv.slice(2);
const p = await open({ port, account, device: '390x844' }); const { page } = p;
const list = (tag) => page.evaluate((tag) => { const o = {}; for (const a of document.getAnimations()) { if (a.effect?.getTiming().iterations !== Infinity) continue; const t = a.effect.target; const r = t.getBoundingClientRect(); const on = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0; const vis = t.checkVisibility({ visibilityProperty: true, opacityProperty: true }); const cls = (t.className.baseVal ?? t.className).toString().trim().split(/\s+/).slice(0, 3).join('.'); const k = `${a.animationName}${a.effect.pseudoElement ?? ''} on ${cls} | ${on ? 'on screen' : 'off screen'}${vis ? '' : ', invisible'}${t.closest('[inert]') ? ', inert' : ''} | ${a.playState}`; o[k] = (o[k] ?? 0) + 1; } return '== ' + tag + '\n' + Object.entries(o).map(([k, n]) => `   ${n}x ${k}`).join('\n'); }, tag).then((x) => console.log(x));
const tab = async (n) => { await page.evaluate((n) => [...document.querySelectorAll('.app-tab')].find((x) => x.textContent.trim() === n)?.click(), n); await page.waitForTimeout(3000); };
await page.waitForTimeout(4000); await list('Home top');
await page.evaluate(() => scrollTo({ top: 99999, behavior: 'instant' })); await page.waitForTimeout(1200); await list('Home bottom');
for (const n of await page.evaluate(() => [...document.querySelectorAll('.app-tab-navigation .app-tab:not(.app-tab-start)')].map((x) => x.textContent.trim()))) { await tab(n); await list(n); await page.evaluate(() => scrollTo({ top: 99999, behavior: 'instant' })); await page.waitForTimeout(1000); }
await tab('Home'); await tab('Today'); await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
const live = await page.evaluate(() => { const b = [...document.querySelectorAll('.live-session button, .next-session-actions .primary')].find((x) => x.checkVisibility()); b?.click(); return b?.textContent; }); console.log('clicked', live);
await page.waitForSelector('.live-workout-sheet:not([hidden])', { timeout: 20000 }).catch((e) => console.log(String(e).slice(0, 80))); await page.waitForTimeout(3000); await list('workout open');
await page.screenshot({ path: `inv-${account}.png` });
await page.evaluate(() => [...document.querySelectorAll('.workout-sheet-grab, .workout-browser button')].find((x) => /Minimise/.test(x.getAttribute('aria-label') ?? ''))?.click()); await page.waitForTimeout(1500); await list('minimised');
console.log(p.problems.slice(0, 5)); await p.close();

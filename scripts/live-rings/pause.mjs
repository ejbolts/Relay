// Which loops run, wait and come back: node pause.mjs port account
import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, account = 'sample-regular'] = process.argv.slice(2);
const p = await open({ port, account, device: '390x844' }); const { page } = p;
await page.addStyleTag({ content: '[class*=toast],dialog,[role=dialog]:not(.live-workout-sheet){display:none!important}' });
const list = async (tag) => { const a = await page.evaluate(() => Object.fromEntries(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).map((a) => [`${a.animationName} on ${(a.effect.target.className.baseVal ?? a.effect.target.className).toString().trim().split(/\s+/).slice(0, 2).join('.')}${a.effect.target.closest('[inert]') ? ' (inert)' : ''}`, `${a.playState} at ${Math.round(a.currentTime)}`]))); await page.waitForTimeout(700); const b = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).map((a) => Math.round(a.currentTime))); console.log('== ' + tag); Object.entries(a).forEach(([k, v], i) => console.log(`   ${k}: ${v}, 0.7 s later ${b[i]}`)); };
const click = async (sel, wait = 1500) => { const ok = await page.evaluate((s) => { const e = document.querySelector(s); e?.click(); return !!e; }, sel); if (!ok) console.log('   no', sel); await page.waitForTimeout(wait); };
await page.waitForTimeout(3000); await list('Home');
await click('.week-card-switch'); await list('Calendar view'); await click('.week-card-switch');
await page.evaluate(() => (document.querySelector('.app-tab-start.live') ?? [...document.querySelectorAll('.next-session-actions .primary')].find((x) => /Start/.test(x.textContent) && x.checkVisibility()))?.click());
await page.waitForSelector('.live-workout-sheet:not([hidden]) .workout-sheet-grab', { timeout: 60000 }); await page.waitForTimeout(3000); await list('Workout open');
await click('.workout-sheet-grab'); await list('Minimised');
await click('.app-tab-start.live', 3000); await list('Opened again'); await click('.workout-sheet-grab'); await list('Minimised again');
const edit = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Edit Home|Customi[sz]e|Edit layout/i.test(x.getAttribute('aria-label') ?? x.textContent)); b?.click(); return b?.getAttribute('aria-label') ?? b?.textContent; }); await page.waitForTimeout(1500); console.log('edit:', edit); await list('Editing Home');
console.log(p.problems.slice(0, 5)); await p.close();

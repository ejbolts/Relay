import { launch, phone, clearPrompts, settle, tap } from '/tmp/relay-review/b-browser/benchlib.mjs';
const b = await launch(); const p = await phone(b, 8267, process.argv[2] ?? 'sample-regular', { init: `localStorage.setItem('x','')` }); const { page, cdp } = p;
await page.goto(p.base); await page.waitForSelector('.next-session-actions .primary', { timeout: 60000 }); await clearPrompts(page, 4000);
const touch = async (sel) => { const at = await page.evaluate((sel) => { const e = [...document.querySelectorAll(sel)].find((e) => e.checkVisibility()); if (!e) return null; e.scrollIntoView({ block: 'center', behavior: 'instant' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel); if (!at) return 'none'; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(1500); return at; };
const shut = async () => { for (let i = 0; i < 6; i += 1) { await page.evaluate(() => { const d = [...document.querySelectorAll('.popup-dialog[open]')].at(-1); d?.querySelector('.popup-dialog-close, .popup-primary-action')?.click(); }); await page.waitForTimeout(500); } };
for (let i = 0; i < 25 && !await page.evaluate(() => !!document.querySelector('.popup-dialog[open]')); i += 1) await page.waitForTimeout(400);
await shut(); await touch('.next-session-actions .next-session-empty, .next-session-actions button:not(.primary)'); await page.waitForTimeout(4000); await page.screenshot({ path: '/tmp/relay-review/a-ch2/f-0.png' }); 
const btn = (re) => page.evaluate((re) => { const e = [...document.querySelectorAll('button')].filter((e) => e.checkVisibility() && new RegExp(re, 'i').test(e.getAttribute('aria-label') ?? e.textContent)).at(-1); e?.click(); return e?.textContent; }, re);
if (!await page.evaluate(() => !!document.querySelector('.exercise-picker'))) console.log(await btn('Add exercise')); await page.waitForTimeout(4000);
await touch('.exercise-picker .exercise-option button, .exercise-picker button.exercise-option, .exercise-picker .exercise-option'); 
await page.screenshot({ path: '/tmp/relay-review/a-ch2/f-pick.png' }); console.log(await btn('Add .*selected|Add selected')); await page.waitForTimeout(3500); await btn('^Add set'); await page.waitForTimeout(1500); await btn('^Add set'); await page.waitForTimeout(1500);

const seen = () => page.evaluate(() => ({ focus: document.activeElement?.tagName + ' ' + (document.activeElement?.getAttribute('aria-label') ?? '') + ' ' + (document.activeElement?.inputMode ?? ''), openEditors: document.querySelectorAll('.workout-browser .set-editor-tools').length, rows: document.querySelectorAll('.workout-browser .row-complete-button').length }));
console.log('started', await seen());
await page.screenshot({ path: '/tmp/relay-review/a-ch2/f-empty.png' });
console.log(await page.evaluate(() => [...document.querySelectorAll('.workout-browser [data-set-key]')].map((e) => Math.round(e.getBoundingClientRect().height))));
await page.evaluate(async () => { const live = await (await fetch('/api/active-workout')).json(); await fetch('/api/active-workout', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ revision: live.revision, base: live.draft, draft: null }) }); });
await b.close();

// Real touches on Undo in the last part of its 5 s (and at the start), with the CPU slowed down.
import { go, reset, logger, cards, draft, brief, removeFast } from './lib.mjs';
const [port, cpu = '1', account = 'sample-heavy'] = process.argv.slice(2);
await reset(+port, account).catch((e) => console.log("reset", e.message.slice(0, 60)));
const r = await go({ port: +port, account }); const { page } = r;
await logger(page); await page.waitForTimeout(1000);
const cdp = await page.context().newCDPSession(page);
if (+cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +cpu });
await page.evaluate(() => {
  window.__ev = []; const at = () => Math.round(performance.now() - (window.__t0 ?? 0));
  for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'mousedown', 'click']) window.addEventListener(t, (e) => window.__ev.push(`${at()} ${t} ${e.target.closest?.('.toast-action') ? 'UNDO' : e.target.closest?.('.toast') ? 'toast' : e.target.className?.toString().slice(0, 30) || e.target.tagName}`), true);
  let seen = null; new MutationObserver(() => { const now = document.querySelector('.toast-action'); if (now !== seen) { if (now && !seen) window.__t0 = performance.now(); window.__ev.push(`${at()} toast ${now ? (seen ? 'REPLACED' : 'in') : 'out'}`); seen = now; } }).observe(document.documentElement, { childList: true, subtree: true });
});
let n = await cards(page).count();
let miss = 0, ok = 0, late = 0;
for (const target of [60, 200, 4300, 4500, 4600, 4700, 4750, 4800, 4850, 4900, 4920, 4940, 4960, 4980]) {
  await page.evaluate(() => { window.__ev = []; window.__t0 = 0; });
  await removeFast(page, n - 1);
  const box = await page.evaluate(() => { const b = document.querySelector('.toast-action')?.getBoundingClientRect(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2, age: performance.now() - window.__t0 }; });
  if (!box) { console.log(target, 'no toast'); continue; }
  await new Promise((d) => setTimeout(d, Math.max(0, target - box.age - 5)));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] });
  await new Promise((d) => setTimeout(d, 70));
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(900);
  const back = await cards(page).count(); const ev = await page.evaluate(() => window.__ev);
  const hit = ev.some((e) => /pointerdown UNDO/.test(e));
  if (hit && back < n) miss += 1; else if (hit) ok += 1; else late += 1;
  console.log(`${target} ms: ${back === n ? 'UNDONE' : 'not undone'} | ${ev.join('; ')}`);


  n = back; if (n < 2) break;
}
console.log({ ok, miss, late }); console.log(r.problems.slice(0, 4)); await r.close();

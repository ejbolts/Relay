// A row tapped, and the list flicked, shortly after the picker opens. node tapflick.mjs account cpu rounds portA,portB..
import { launch, home, logger } from '/tmp/relay-review/b-ch2/common.mjs';
const [account, cpu, rounds, ports] = process.argv.slice(2);
const b = await launch(); const S = [];
for (const port of ports.split(',')) { const p = await home(b, port, account); await logger(p); S.push({ port, p, m: {} }); }
const med = (a) => { a = a.filter(Number.isFinite).sort((x, y) => x - y); const n = a.length >> 1; return a.length ? `${Math.round(a.length % 2 ? a[n] : (a[n - 1] + a[n]) / 2)} (${Math.round(a[0])}-${Math.round(a.at(-1))}) n${a.length}` : '-'; };
for (let i = 0; i <= +rounds; i++) for (const s of i % 2 ? [...S].reverse() : S) {
  const { page, cdp, throttle } = s.p; const put = (k, v) => i > 0 && (s.m[k] ??= []).push(v); await page.bringToFront(); await throttle(+cpu); await page.waitForTimeout(500);
  const T = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 130, y }] });
  const open = async () => { await page.evaluate(() => { window.__open = performance.now(); [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent) && x.checkVisibility()).click(); }); await page.waitForFunction(() => document.querySelectorAll('.exercise-picker .exercise-option').length > 5, null, { polling: 30 }); };
  const close = async () => { await page.evaluate(() => { document.querySelectorAll('.exercise-option-select[aria-pressed="true"]').forEach((x) => x.click()); document.querySelector('.exercise-picker .popup-dialog-close').click(); }); await page.waitForFunction(() => !document.querySelector('.exercise-picker'), null, { polling: 100 }); await page.waitForTimeout(500); };
  await open(); await page.evaluate(() => { window.__sel = new Promise((done) => { addEventListener('touchstart', (e) => { const t = e.timeStamp; const look = () => (document.querySelector('.exercise-option-select[aria-pressed="true"]') ? setTimeout(() => done([performance.now() - t, t - window.__open, document.querySelectorAll('.exercise-option').length])) : performance.now() - t > 9000 ? done([NaN, 0, 0]) : requestAnimationFrame(look)); requestAnimationFrame(look); }, { capture: true, once: true, passive: true }); }); });
  await T('touchStart', 480); await T('touchEnd'); let r = await page.evaluate(() => Promise.race([window.__sel, new Promise((d) => setTimeout(() => d([NaN, 0, 0]), 9500))])); put('tap: row chosen after', r[0]); put('tap: how long after opening', r[1]); put('tap: rows drawn when chosen', r[2]);
  await page.waitForTimeout(1200); await close();
  await open(); await page.evaluate(() => { const l = document.querySelector('.exercise-list'); window.__f = new Promise((done) => { let stuck = 0, last = performance.now(), first = 0; const t0 = last; const total = 40; const look = () => { const now = performance.now(); const n = document.querySelectorAll('.exercise-option').length; if (l.scrollTop > 5 && !first) first = now; if (n < total && l.scrollTop + l.clientHeight >= l.scrollHeight - 2) stuck += now - last; last = now; if (now - t0 > 4500) done([stuck, l.scrollTop, n]); else requestAnimationFrame(look); }; requestAnimationFrame(look); }); });
  for (let f = 0; f < 3; f++) { await T('touchStart', 640); for (let k = 1; k <= 5; k++) { await T('touchMove', 640 - k * 70); await page.waitForTimeout(12); } await T('touchEnd'); await page.waitForTimeout(120); }
  r = await page.evaluate(() => window.__f); put('flick: held at the end of the drawn rows', r[0]); put('flick: got to (px)', r[1]); await close(); await throttle(1);
}
for (const s of S) { console.log(`${account} ${cpu}x port ${s.port} errors ${s.p.errors.length}`); for (const [k, v] of Object.entries(s.m)) console.log(`  ${k.padEnd(42)} ${med(v)}`); }
await b.close();

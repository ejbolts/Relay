// Ticking sets many times over in one workout per build, in turn: node tick.mjs account cpu ticks
import { launch, home, logger, settle, tap, byText } from './common.mjs';
const [account, cpu, ticks] = process.argv.slice(2);
const b = await launch(); const S = []; for (const port of [8283, 8284]) { const p = await home(b, port, account); await logger(p); await p.throttle(+cpu); S.push({ port, p, on: [], off: [] }); }
const med = (a, k) => { const v = a.map((x) => x[k]).filter(Number.isFinite).sort((x, y) => x - y); return `${Math.round(v[v.length >> 1])} (${Math.round(v[0])}-${Math.round(v.at(-1))})`; };
for (let i = 0; i < +ticks; i++) for (const s of i % 2 ? [...S].reverse() : S) { const { page, cdp } = s.p; await page.bringToFront(); await page.waitForTimeout(300);
  const n = await page.evaluate(() => document.querySelectorAll('.workout-browser .row-complete-button.done').length);
  const left = await page.evaluate(() => document.querySelectorAll('.workout-browser .row-complete-button:not(.done)').length);
  if (!left) { await page.evaluate(() => document.querySelector('.add-set-button').click()); await page.waitForTimeout(700); }
  const r = await tap(page, cdp, byText, (n) => document.querySelectorAll('.workout-browser .row-complete-button.done').length > n, { arg: ['.workout-browser .row-complete-button:not(.done)', 'Complete set'], readyArg: n, limit: 6000 }).catch((e) => { console.log(s.port, String(e).slice(0, 90)); return null; });
  if (r) s.on.push(r); await page.evaluate(() => { for (const d of document.querySelectorAll('dialog[open]')) { if (d.classList.contains('live-workout-sheet')) continue; [...d.querySelectorAll('button')].find((x) => /^(Got it|Close|Keep|Save|Yes)/.test(x.getAttribute('aria-label') || x.textContent.trim()))?.click(); } }); }
for (const s of S) console.log(s.port, 'ticks', s.on.length, 'answer', med(s.on, 'ready'), ' tap-to-paint', med(s.on, 'inp'), ' long tasks', med(s.on, 'long'), ' all:', s.on.map((r) => Math.round(r.ready)).join(','));
await b.close();

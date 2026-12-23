// What a person sees while the picker fills: rows and list height over time, a flick right after it opens, and fast typing.
// node picker.mjs account cpu rounds
import { launch, home, logger, settle } from './common.mjs';
const L = (m) => console.log(new Date().toISOString().slice(14, 19), m);
const [account, cpu, rounds] = process.argv.slice(2);
const b = await launch(); const S = [];
for (const port of [8283, 8284]) { const p = await home(b, port, account); await logger(p); S.push({ port, p, r: [] }); }
const med = (a) => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? `${Math.round(a[a.length >> 1])} (${Math.round(a[0])}-${Math.round(a.at(-1))})` : '-'; };
for (let i = 0; i <= +rounds; i++) for (const s of S) {
  const { page, cdp, throttle } = s.p; await page.bringToFront(); L('front ' + s.port); await throttle(+cpu); await page.waitForTimeout(600);
  const open = async () => { await page.evaluate(() => { window.__p = []; const t0 = performance.now(); const look = () => { const l = document.querySelector('.exercise-picker .exercise-list'); if (l) { const n = l.querySelectorAll('.exercise-option').length; const last = window.__p.at(-1); if (!last || last[1] !== n) window.__p.push([Math.round(performance.now() - t0), n, l.scrollHeight, l.scrollTop]); } if (performance.now() - t0 < 6000) requestAnimationFrame(look); }; const btn = [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent) && x.checkVisibility()); btn.click(); requestAnimationFrame(look); }); await page.waitForFunction(() => document.querySelectorAll('.exercise-picker .exercise-option').length > 5, null, { polling: 'raf' }); };
  const shutPicker = async () => { await page.evaluate(() => [...document.querySelectorAll('.exercise-picker button')].find((x) => /Close/.test(x.getAttribute('aria-label') ?? ''))?.click()); for (let k = 0; k < 60 && (await page.evaluate(() => !!document.querySelector('.exercise-picker'))); k++) await page.waitForTimeout(150); await page.waitForTimeout(600); };
  L('start');
  await open(); await page.waitForTimeout(3500); const fill = await page.evaluate(() => window.__p); await shutPicker();
  L('filled');
  await open(); const box = await page.evaluate(() => { const r = document.querySelector('.exercise-picker .exercise-list').getBoundingClientRect(); return { x: r.x + 60, y: r.bottom - 60 }; });
  for (let f = 0; f < 4; f++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x, y: box.y }] }); for (let m = 1; m <= 5; m++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: box.x, y: box.y - 64 * m }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
  const mid = await page.evaluate(() => { const l = document.querySelector('.exercise-picker .exercise-list'); return [Math.round(l.scrollTop), l.scrollHeight, l.querySelectorAll('.exercise-option').length]; });
  await page.waitForTimeout(1500); const end = await page.evaluate(() => Math.round(document.querySelector('.exercise-picker .exercise-list').scrollTop)); await shutPicker();
  L('flicked');
  await open(); await page.evaluate(() => { document.querySelector('.exercise-picker input').focus(); window.__q = []; const t0 = performance.now(); let last = ''; const look = () => { const l = document.querySelector('.exercise-picker .exercise-list'); if (l) { const k = document.querySelector('.exercise-picker input').value + '|' + (l.querySelector('strong')?.textContent ?? '-') + '|' + l.querySelectorAll('.exercise-option').length; if (k !== last) { last = k; window.__q.push([Math.round(performance.now() - t0), k]); } } if (performance.now() - t0 < 5000) requestAnimationFrame(look); }; requestAnimationFrame(look); });
  for (const k of 'curl') { await page.keyboard.press(k); await page.waitForTimeout(90); } await page.waitForTimeout(3000); const q = await page.evaluate(() => window.__q); await shutPicker();
  await throttle(1);
  console.log(s.port, 'round', i, JSON.stringify({ first: fill[0], full: fill.at(-1), mid, end, q: q.at(-1) }));
  if (i) s.r.push({ first: fill[0], full: fill.at(-1), steps: fill.length, mid, end, q });
}
for (const s of S) { console.log(s.port, 'first rows', med(s.r.map((x) => x.first[0])), 'rows', s.r[0].first[1], '| all rows', med(s.r.map((x) => x.full[0])), 'rows', s.r[0].full[1], '| height', s.r[0].first[2], '->', s.r[0].full[2]);
  console.log('   flick: position when it ended', med(s.r.map((x) => x.mid[0])), 'rows then', s.r.map((x) => x.mid[2]).join(','), ' after 1.5 s', med(s.r.map((x) => x.end)));
  console.log('   typing "curl": results settled at', med(s.r.map((x) => x.q.at(-1)[0]))); console.log('   ', JSON.stringify(s.r[0].q)); }
await b.close();

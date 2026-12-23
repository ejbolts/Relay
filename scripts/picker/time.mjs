// Base against the change, taking turns: open, first letter, whole word, close, and a row tapped the moment it shows.
// node time.mjs account cpu rounds portA,portB[,portC]
import { launch, home, logger } from '/tmp/relay-review/b-ch2/common.mjs';
const [account, cpu, rounds, ports] = process.argv.slice(2);
const L = (m) => process.env.V && console.error(new Date().toISOString().slice(14, 23), m);
const b = await launch(); const S = [];
for (const port of ports.split(',')) { const p = await home(b, port, account); await logger(p); L('logger ' + port);
  await p.page.evaluate(() => {
    const rows = () => document.querySelectorAll('.exercise-picker .exercise-option');
    const painted = (fn) => { const c = new MessageChannel(); c.port1.onmessage = () => fn(performance.now()); c.port2.postMessage(0); };
    /** The time the frame that first satisfies `ok` was presented. */
    window.when = (ok, limit = 12000) => new Promise((done) => { const until = performance.now() + limit; const look = () => (ok() ? painted(done) : performance.now() > until ? done(NaN) : requestAnimationFrame(look)); requestAnimationFrame(look); });
    /** The last time the list changed, once it has been still for `quiet` ms. */
    window.still = (quiet = 900, limit = 9000) => new Promise((done) => { const t0 = performance.now(); let last = '', at = t0; const look = () => { const k = [...rows()].map((r) => r.dataset.exerciseId).join(); const now = performance.now(); if (k !== last) { last = k; painted((t) => { at = t; }); at = now; } if (now - at > quiet || now - t0 > limit) done([at, rows().length]); else requestAnimationFrame(look); }; requestAnimationFrame(look); });
    window.shown = () => rows().length > 5 && rows()[0].checkVisibility();
    window.gone = () => !document.querySelector('.exercise-picker');
    window.chosen = () => !!document.querySelector('.exercise-picker .exercise-option-select[aria-pressed="true"]');
  });
  S.push({ port, p, m: {} }); }
const add = (s, k, v) => (s.m[k] ??= []).push(v);
const med = (a) => { a = a.filter(Number.isFinite).sort((x, y) => x - y); const n = a.length >> 1; return a.length ? `${Math.round(a.length % 2 ? a[n] : (a[n - 1] + a[n]) / 2)} (${Math.round(a[0])}-${Math.round(a.at(-1))}) n${a.length}` : '-'; };
const fixed = async (s) => { const c = await b.newContext(); const q = await c.newPage(); const d = await c.newCDPSession(q); await d.send('Emulation.setCPUThrottlingRate', { rate: +cpu }); add(s, 'fixed work', await q.evaluate(() => { const t = performance.now(); let x = 0; for (let n = 0; n < 4e7; n += 1) x = (x + n * 7) % 1000003; window.__x = x; return performance.now() - t; })); await c.close(); };
for (let i = 0; i <= +rounds; i++) for (const s of i % 2 ? [...S].reverse() : S) {
  const { page, cdp, throttle } = s.p; const put = (k, v) => i > 0 && add(s, k, v);
  await page.bringToFront(); await throttle(+cpu); await page.waitForTimeout(500);
  const touch = async (at) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
  const mid = (fn) => page.evaluate(`(() => { const r = (${fn})().getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const arm = (ok) => page.evaluate((ok) => { window.__up = NaN; addEventListener('pointerup', (e) => { window.__up = e.timeStamp; }, { capture: true, once: true }); window.__done = window.when(window[ok]); window.__m.tasks.length = 0; }, ok);
  const button = `() => { const b = [...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent) && x.checkVisibility()); const r = b.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 90) b.scrollIntoView({ block: 'center', behavior: 'instant' }); return b; }`;
  const open = async (still = true) => { const at = await mid(button); await page.waitForTimeout(150); await arm('shown'); await touch(at); const r = await page.evaluate(async () => { const at = await window.__done; return [at - window.__up, window.__up]; }); if (!still) return r; const w = await page.evaluate(() => window.still()); return [r[0], w[0] - r[1], w[1], await page.evaluate((up) => { const t = window.__m.tasks.filter((x) => x[0] + x[1] > up).map((x) => x[1]); return Math.max(0, ...t); }, r[1])]; };
  const close = async () => { const at = await mid(`() => document.querySelector('.exercise-picker .popup-dialog-close')`); await arm('gone'); await touch(at); const r = await page.evaluate(async () => (await window.__done) - window.__up); await page.waitForTimeout(700); return r; };
  const letters = async (word, gap) => { await page.evaluate(() => { window.__m.events.length = 0; }); const t0 = await page.evaluate(() => performance.now()); for (const k of word) { await page.keyboard.press(k); if (gap) await page.waitForTimeout(gap); } const w = await page.evaluate(() => window.still()); return page.evaluate(([w, t0]) => [Math.max(0, ...window.__m.events.map((e) => e[2])), w[0] - t0, w[1]], [w, t0]); };
  L('start ' + s.port); let r = await open(); put('open: first rows on screen', r[0]); put('open: whole list on screen', r[1]); put('open: longest task', r[3]); s.rows = r[2];
  put('close', await close()); L('closed');
  await open(); await page.evaluate(() => document.querySelector('.exercise-picker input').focus()); await page.waitForTimeout(300);
  r = await letters('c', 0); put('first letter: shows', r[0]); put('first letter: results settled', r[1]);
  await page.keyboard.press('Backspace'); await page.evaluate(() => window.still());
  r = await letters('curl', 90); put('"curl": slowest letter', r[0]); put('"curl": results settled', r[1]); s.word = r[2];
  await page.evaluate(() => document.activeElement.blur()); await close(); L('typed');
  await open(false); const row = await mid(`() => document.querySelectorAll('.exercise-picker .exercise-option-copy')[2]`); await arm('chosen'); await touch(row); r = await page.evaluate(async () => (await window.__done) - window.__up); put('row tapped at once: chosen', r);
  await page.evaluate(() => window.still(500)); await page.evaluate(() => document.querySelector('.exercise-picker .exercise-option-select[aria-pressed="true"]')?.click()); await close(); L('chosen');
  await throttle(1); await fixed(s);
}
for (const s of S) { console.log(`${account} ${cpu}x port ${s.port} rows ${s.rows} word ${s.word} errors ${s.p.errors.length}`); for (const [k, v] of Object.entries(s.m)) console.log(`  ${k.padEnd(34)} ${med(v)}`); }
await b.close();

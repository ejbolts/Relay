// Base against the change, taking turns: open, first letter, whole word, close, and a row tapped the moment it shows.
// processor time, not clock time: node cpu.mjs account cpu rounds portA,portB[,portC]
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

for (const s of S) { await s.p.cdp.send('Performance.setTimeDomain', { timeDomain: 'threadTicks' }).catch((e) => console.log(e.message)); await s.p.cdp.send('Performance.enable'); }
for (let i = 0; i <= +rounds; i++) for (const s of i % 2 ? [...S].reverse() : S) {
  const { page, cdp } = s.p; const put = (k, v) => i > 0 && add(s, k, v);
  await page.bringToFront(); await page.waitForTimeout(400);
  const m = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const diff = (k, a, b) => { for (const [n, f] of [['task', 'TaskDuration'], ['script', 'ScriptDuration'], ['style', 'RecalcStyleDuration'], ['layout', 'LayoutDuration']]) put(`${k} ${n}`, (b[f] - a[f]) * 1000); put(`${k} style passes`, b.RecalcStyleCount - a.RecalcStyleCount); };
  const go = async (k, act, ok) => { const a = await m(); await page.evaluate(([act, ok]) => new Promise((done) => { (0, eval)(act); const look = () => ((0, eval)(ok) ? requestAnimationFrame(() => setTimeout(done)) : requestAnimationFrame(look)); requestAnimationFrame(look); }), [act, ok]); const b = await m(); diff(k, a, b); return b; };
  const a = await go('open to first rows', `[...document.querySelectorAll('.workout-browser button')].find((x) => /Add exercise/.test(x.textContent) && x.checkVisibility()).click()`, 'window.shown()');
  await page.waitForTimeout(2500); const c = await m(); diff('then to the whole list', a, c); s.rows = await page.evaluate(() => document.querySelectorAll('.exercise-picker .exercise-option').length);
  const x = await m(); await page.evaluate(() => { const i = document.querySelector('.exercise-picker input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, 'c'); i.dispatchEvent(new Event('input', { bubbles: true })); }); await page.waitForTimeout(1500); diff('letter with its results', x, await m());
  await go('close', `document.querySelector('.exercise-picker .popup-dialog-close').click()`, 'window.gone()'); await page.waitForTimeout(500);
}
for (const s of S) { console.log(`${account} port ${s.port} rows ${s.rows}`); for (const [k, v] of Object.entries(s.m)) console.log(`  ${k.padEnd(36)} ${med(v)}`); }
await b.close();

// Tick and add set, measured with the bench's own tap(). node tickadd.mjs account cpu rounds portA,portB
import { launch, phone, clearPrompts, settle, tap, median } from '/tmp/relay-review/b-browser/benchlib.mjs';
const [account, cpu, rounds, ports] = process.argv.slice(2); const P = ports.split(','); const R = {}; const names = {};
const add = (port, k, v) => ((R[k] ??= {})[port] ??= []).push(v);
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && ((e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const b = await launch(); let failed = 0;
const put = async (p) => { const api = p.context.request; const live = await (await api.get(`${p.base}/api/active-workout`)).json(); if (live.draft) await api.put(`${p.base}/api/active-workout`, { data: { revision: live.revision, base: live.draft, draft: null }, headers: { origin: p.base } }); };
const round = async (port, count) => {
  const first = await phone(b, port, account); await put(first); await first.context.close();
  const p = await phone(b, port, account); const { page, cdp } = p; await page.goto(`${p.base}/`); await page.waitForSelector('.next-session-actions .primary'); await clearPrompts(page, 3000); await settle(page, 1200);
  await page.evaluate(() => document.querySelector('.next-session-actions .primary').click()); await page.waitForSelector('.workout-browser .row-complete-button'); await clearPrompts(page, 1500);
  await p.throttle(+cpu); await settle(page, 1000);
  const fixed = await page.evaluate(() => { const t = performance.now(); let x = 0; for (let n = 0; n < 4e7; n += 1) x = (x + n * 7) % 1000003; window.__x = x; return performance.now() - t; }); if (count) add(port, 'fixed sum', fixed);
  const T = (arg, ready, readyArg) => tap(page, cdp, byText, ready, { arg, readyArg });
  for (let n = 0; n < 4; n += 1) { const r = await T(['.workout-browser .row-complete-button:not(.done)', 'Complete set'], (n) => document.querySelectorAll('.workout-browser .row-complete-button.done').length > n, n); if (count) { add(port, 'tick: shown', r.ready); add(port, 'tick: inp', r.inp); add(port, 'tick: long tasks', r.long); } }
  for (let n = 0; n < 4; n += 1) { const sets = await page.evaluate(() => document.querySelectorAll('.workout-browser .row-complete-button').length); const r = await T(['.add-set-button', 'Add set'], (n) => document.querySelectorAll('.workout-browser .row-complete-button').length > n, sets); if (count) { add(port, 'add set: shown', r.ready); add(port, 'add set: inp', r.inp); add(port, 'add set: long tasks', r.long); } }
  if (p.errors.length) console.log(port, p.errors); await p.throttle(1); await put(p); await p.context.close();
};
for (let i = 0; i < +rounds; i += 1) for (const port of i % 2 ? [...P].reverse() : P) try { await round(port, true); } catch (e) { failed += 1; console.log('round', i, port, 'failed:', String(e.message).slice(0, 160)); }
const f = (v = []) => { const s = v.filter(Number.isFinite); return s.length ? `${Math.round(median(s))} (${Math.round(Math.min(...s))}-${Math.round(Math.max(...s))}) n${s.length}${s.length < v.length ? ` +${v.length - s.length} never` : ''}` : '-'; };
console.log(`${account} ${cpu}x ports ${ports} failed rounds ${failed}`); for (const [k, o] of Object.entries(R)) console.log(k.padEnd(22), P.map((x) => f(o[x]).padEnd(26)).join('')); await b.close();

// node startcmp.mjs 8289:mine,8290:base <rounds> : cold and second "Start workout", sides taking turns in one browser.
import { launch, phone, clearPrompts, settle, tap, median } from '/tmp/relay-review/b-browser/benchlib.mjs';
const sides = process.argv[2].split(',').map((x) => x.split(':')), rounds = Number(process.argv[3]), account = 'sample-heavy';
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && e.textContent.includes(text));
const ready = () => !!document.querySelector('.workout-browser .row-complete-button, .workout-browser .live-workout-finish')?.checkVisibility();
const browser = await launch(); const out = {};
const discard = async (port) => { const c = await phone(browser, port, account); const api = c.context.request; const live = await (await api.get(`${c.base}/api/active-workout`)).json(); if (live.draft) await api.put(`${c.base}/api/active-workout`, { data: { revision: live.revision, base: live.draft, draft: null }, headers: { origin: c.base } }); await c.context.close(); };
for (const [port] of sides) { const f = await phone(browser, port, account); await f.page.goto(`${f.base}/`); await f.page.waitForSelector('.app-tab'); await clearPrompts(f.page, 7000); await f.context.close(); await discard(port); }
for (let r = 0; r < rounds; r++) for (const [port, side] of r % 2 ? [...sides].reverse() : sides) {
  const p = await phone(browser, port, account); const { page, cdp } = p; await page.goto(`${p.base}/`);
  await page.waitForFunction(async () => { if (!navigator.serviceWorker?.controller) return false; for (const k of await caches.keys()) if ((await (await caches.open(k)).keys()).length > 120) return true; return false; }, null, { timeout: 60000, polling: 500 });
  await clearPrompts(page, 2500); await settle(page, 2000); await p.throttle(4); await settle(page, 800);
  const t = await tap(page, cdp, byText, ready, { arg: ['.next-session-actions .primary', 'Start workout'] });
  (out[side] ??= []).push({ ready: Math.round(t.ready), worst: Math.round(t.worst), long: Math.round(t.long) });
  await p.throttle(1); await p.context.close(); await discard(port);
}
await browser.close();
for (const side of Object.keys(out)) for (const k of ['ready', 'worst', 'long']) console.log(process.argv[2], side.padEnd(5), k.padEnd(6), 'median', median(out[side].map((x) => x[k])), JSON.stringify(out[side].map((x) => x[k])));

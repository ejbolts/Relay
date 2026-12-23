// node exp.mjs <card|tick|tabs|dialog> <account> <runs> <cpu> <variant,variant>
import { chromium, launch, phone, clearPrompts, settle, tap, median, stat, tabButton } from '/tmp/relay-review/b-browser/benchlib.mjs';
const [what, account = 'sample-heavy', runsArg = '5', cpuArg = '4', variants = 'off'] = process.argv.slice(2);
const runs = +runsArg, cpu = +cpuArg, port = process.env.PORT ?? 8267;
const browser = await launch();
const out = {};
const add = (v, k, x) => { ((out[v] ??= {})[k] ??= []).push(x); };
const metrics = async (cdp) => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
const start = async (variant, hash = '') => {
  const p = await phone(browser, port, account, { cpu: 1, init: `localStorage.setItem('x', ${JSON.stringify(variant === 'off' ? '' : variant)})` });
  await p.cdp.send('Performance.enable');
  await p.page.goto(`${p.base}/${hash}`); await p.page.waitForSelector('.app-tab'); await clearPrompts(p.page, 2500); for (let i = 0; i < 25 && !await p.page.evaluate(() => !!document.querySelector('.popup-dialog[open]')); i += 1) await p.page.waitForTimeout(400); await shut(p.page); await settle(p.page, 800, 8000);
  await p.throttle(cpu); await settle(p.page, 300, 5000);
  return p;
};
const shut = async (page) => { for (let i = 0; i < 4; i += 1) { await page.evaluate(() => document.querySelector('.popup-dialog[open] .popup-dialog-close')?.click()); await page.waitForTimeout(400); } };
const frames = (page) => page.evaluate(() => { const m = window.__m; const f = m.frames.filter((t) => t > m.t0 && t < m.t0 + 900); const g = f.slice(1).map((t, i) => t - f[i]); return { n: f.length, slow: g.filter((x) => x > 34).length, worst: Math.max(0, ...g) }; });
async function timed(p, v, name, find, ready, opts) {
  const before = await metrics(p.cdp);
  const r = await tap(p.page, p.cdp, find, ready, { ...opts, after: opts?.after ?? 500 });
  const after = await metrics(p.cdp);
  add(v, `${name}.ready`, r.ready); add(v, `${name}.inp`, r.inp); add(v, `${name}.long`, r.long); add(v, `${name}.shift`, r.shift);
  const f = await frames(p.page); add(v, `${name}.frames900`, f.n); add(v, `${name}.gaps>34`, f.slow); add(v, `${name}.worst`, f.worst);
  add(v, `${name}.layoutMs`, 1000 * (after.LayoutDuration - before.LayoutDuration)); add(v, `${name}.styleMs`, 1000 * (after.RecalcStyleDuration - before.RecalcStyleDuration));
  add(v, `${name}.scriptMs`, 1000 * (after.ScriptDuration - before.ScriptDuration)); add(v, `${name}.layouts`, after.LayoutCount - before.LayoutCount);
  return r;
}
const byText = ([sel, text]) => [...document.querySelectorAll(sel)].find((e) => e.checkVisibility() && (text === undefined || (e.getAttribute('aria-label') ?? '').includes(text) || e.textContent.includes(text)));
const V = variants.split(',');
if (what === 'card') {
  const ps = {};
  for (const v of V) { ps[v] = await start(v); const at = await ps[v].page.evaluate(() => { [...document.querySelectorAll('.app-tab')].find((b) => b.textContent.trim() === 'Training').click(); }); await ps[v].page.waitForFunction(() => document.querySelectorAll('.history-card-summary').length >= 10, null, { polling: 200 }).catch(() => {}); await ps[v].page.waitForTimeout(2500); await shut(ps[v].page); await settle(ps[v].page, 800); }
  await ps[V[0]].page.bringToFront(); const n = 5 || await ps[V[0]].page.evaluate(() => [...document.querySelectorAll('.history-card-summary')].filter((e) => e.checkVisibility()).length);
  for (let i = 0; i < runs; i += 1) for (const v of V) {
    const p = ps[v]; await p.page.bringToFront(); const k = i % n;
    const nth = (n) => [...document.querySelectorAll('.history-card-summary')].filter((e) => e.checkVisibility())[n];
    const y0 = await p.page.evaluate((k) => { const e = [...document.querySelectorAll('.history-card-summary')].filter((e) => e.checkVisibility())[k]; e.scrollIntoView({ block: 'center', behavior: 'instant' }); return e.getBoundingClientRect().top; }, k);
    await timed(p, v, 'open', nth, (n) => [...document.querySelectorAll('.history-card')].filter((e) => e.checkVisibility())[n]?.classList.contains('open'), { arg: k, readyArg: k });
    if (process.env.SHOT) await p.page.screenshot({ path: `card-${v}-${i}.png` });
    add(v, 'open.rowMoved', Math.abs(await p.page.evaluate((k) => [...document.querySelectorAll('.history-card-summary')].filter((e) => e.checkVisibility())[k].getBoundingClientRect().top, k) - y0));
    await timed(p, v, 'close', nth, (n) => !document.querySelector('.history-card.open'), { arg: k, readyArg: k });
  }
}
if (what === 'tick') {
  for (let i = 0; i < runs; i += 1) for (const v of V) {
    const p = await start(v); await p.page.waitForSelector('.next-session-actions .primary');
    await tap(p.page, p.cdp, byText, () => !!document.querySelector('.workout-browser .row-complete-button')?.checkVisibility(), { arg: ['.next-session-actions .primary', 'Start workout'] }); await p.page.screenshot({ path: 'tick-start.png' }); await p.page.waitForSelector('.workout-browser .set-grid .row-complete-button', { timeout: 30000 });
     await settle(p.page, 600);
    for (let n = 0; n < 4; n += 1) {
      const pos = () => p.page.evaluate(() => { const g = document.querySelector('.workout-browser .set-grid'); const o = g.getBoundingClientRect().top; return [...g.querySelectorAll('.row-complete-button')].map((e) => Math.round(e.getBoundingClientRect().top - o)); });
      const a = await pos();
      await timed(p, v, 'tick', byText, (n) => document.querySelectorAll('.workout-browser .row-complete-button.done').length > n, { arg: ['.workout-browser .row-complete-button:not(.done)', 'Complete set'], readyArg: n });
      const b = await pos(); add(v, 'tick.maxRowMove', Math.max(...a.map((y, j) => Math.abs((b[j] ?? y) - y))));
    }
    await p.page.evaluate(async () => { const live = await (await fetch('/api/active-workout')).json(); await fetch('/api/active-workout', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ revision: live.revision, base: live.draft, draft: null }) }); });
    await p.context.close();
  }
}
if (what === 'tabs') {
  const ps = {};
  for (const v of V) { ps[v] = await start(v); for (const t of ['Training', 'Social', 'Body', 'Home']) { await ps[v].page.evaluate((t) => [...document.querySelectorAll('.app-tab')].find((b) => b.textContent.trim() === t).click(), t); await settle(ps[v].page, 500); } }
  const READY = { Home: () => location.hash === '#dashboard' && !!document.querySelector('.today-screen')?.checkVisibility(), Training: () => location.hash === '#training' && !!document.querySelector('.history-screen')?.checkVisibility() };
  for (let i = 0; i < runs; i += 1) for (const v of V) for (const t of ['Training', 'Home']) {
    await ps[v].page.bringToFront(); await timed(ps[v], v, t, tabButton, READY[t], { arg: t });
  }
  for (const v of V) { out[v].popstateMs = await ps[v].page.evaluate(() => window.__sbs ?? []); out[v].histLen = [await ps[v].page.evaluate(() => history.state.index)]; }
}
if (what === 'dialog') {
  const ps = {}; for (const v of V) ps[v] = await start(v);
  for (let i = 0; i < runs; i += 1) for (const v of V) {
    const p = ps[v]; await p.page.bringToFront();
    await timed(p, v, 'open', byText, () => !!document.querySelector('.popup-dialog--dialog[open]')?.checkVisibility(), { arg: [process.env.OPENER ?? 'button', process.env.OPENTEXT ?? 'otifications'] });
    if (i === 0) console.log(v, await p.page.evaluate(() => { const d = document.querySelector('.popup-dialog[open]'); return `${d.className} ${d.querySelectorAll('*').length} ${getComputedStyle(d, '::backdrop').backdropFilter}`; }));
    await timed(p, v, 'close', byText, () => !document.querySelector('.popup-dialog[open]'), { arg: ['.popup-dialog-close', 'Close'] });
  }
}
await browser.close();
for (const [v, m] of Object.entries(out)) for (const [k, x] of Object.entries(m)) { const s = stat(x, k.includes('shift') ? 3 : 0); console.log(`${what} ${account} ${cpu}x ${v.padEnd(6)} ${k.padEnd(18)} ${s.median} (${s.min}-${s.max}) n${s.n}`); }

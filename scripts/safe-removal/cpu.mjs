// CPU time the page's main thread spends on a tick and on Add set, base and mine taking turns in one browser.
// Thread time (CDP threadTicks) leaves out the time the thread waited for a busy machine.
import { launch, phone, clearPrompts, settle } from '/tmp/relay-review/b-browser/benchlib.mjs';
const [ports, ticks = '8', adds = '4'] = process.argv.slice(2);
const sides = Object.fromEntries(['base', 'mine'].map((k, i) => [k, +ports.split(',')[i]]));
const browser = await launch(); const p = {};
const read = async (s) => { const { metrics } = await s.cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map((x) => [x.name, x.value * 1000])); return { task: m.TaskDuration, script: m.ScriptDuration, style: m.LayoutDuration + m.RecalcStyleDuration }; };
for (const [k, port] of process.env.FIRST === 'mine' ? Object.entries(sides).reverse() : Object.entries(sides)) {
  const s = (p[k] = await phone(browser, port, 'sample-heavy')); const { page } = s;
  const live = await (await s.context.request.get(`${s.base}/api/active-workout`)).json();
  if (live.draft) await s.context.request.put(`${s.base}/api/active-workout`, { data: { revision: live.revision, base: live.draft, draft: null }, headers: { origin: s.base } });
  await page.goto(`${s.base}/#dashboard`); await page.waitForSelector('.next-session h2', { timeout: 60000 }); await clearPrompts(page, 2500);
  await page.evaluate(() => [...document.querySelectorAll('.next-session-actions .primary')].find((b) => /Start workout/.test(b.textContent)).click());
  await page.waitForSelector('.workout-browser .row-complete-button', { timeout: 60000 }); await clearPrompts(page, 2000);
  await s.cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
}
const act = async (s, kind) => {
  await s.page.bringToFront(); await clearPrompts(s.page, 250); await settle(s.page, 700, 8000);
  const count = (q) => s.page.locator(q).count(); const q = kind === 'tick' ? '.workout-browser .row-complete-button.done' : '.workout-browser .row-complete-button';
  const was = await count(q); const a = await read(s);
  await s.page.evaluate((kind) => { const sel = kind === 'tick' ? '.workout-browser .row-complete-button:not(.done)' : '.workout-browser .add-set-button'; [...document.querySelectorAll(sel)].find((b) => b.checkVisibility()).click(); }, kind);
  await s.page.waitForTimeout(700); await settle(s.page, 400, 6000); const b = await read(s); const now = await count(q);
  return { ok: now > was, task: b.task - a.task, script: b.script - a.script, style: b.style - a.style };
};
for (const [kind, n] of [['tick', +ticks], ['add', +adds]]) for (let i = 0; i < n; i += 1) for (const k of (i % 2 === 1) !== (process.env.FIRST === 'mine') ? ['mine', 'base'] : ['base', 'mine']) {
  const r = await act(p[k], kind); console.log(JSON.stringify({ kind, k, i, ok: r.ok, task: Math.round(r.task), script: Math.round(r.script), style: Math.round(r.style) }));
}
console.log(JSON.stringify({ errors: [p.base.errors, p.mine.errors] })); await browser.close();

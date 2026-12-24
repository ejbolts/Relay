// Main-thread CPU time (thread ticks) of Start workout and of the first two ticks, alternating builds. sample-regular.
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [, , rounds, ...ports] = process.argv; const sides = { base: Number(ports[0]), mine: Number(ports[1]) };
const out = { base: { start: [], script: [], tick: [] }, mine: { start: [], script: [], tick: [] } }; const s = {};
for (const side of ['base', 'mine']) { const o = await open({ port: sides[side], account: 'sample-regular', device: '390x844' }); o.page.setDefaultTimeout(30000);
  await o.page.addLocatorHandler(o.page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await o.page.keyboard.press('Escape'); });
  o.cdp = await o.context.newCDPSession(o.page); await o.cdp.send('Performance.enable', { timeDomain: 'threadTicks' }); s[side] = o; }
for (let round = 0; round < Number(rounds); round += 1) for (const side of round % 2 ? ['mine', 'base'] : ['base', 'mine']) {
  try {
  const { page, context, base, cdp } = s[side];
  const read = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const live = await (await context.request.get(`${base}/api/active-workout`)).json(); if (live.draft) await context.request.put(`${base}/api/active-workout`, { headers: { origin: base }, data: { revision: live.revision, base: live.draft, draft: null } });
  await page.goto('about:blank'); await page.goto(`${base}/#dashboard`); await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload();
  await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 2500);
  const cost = async (act, wait) => { const a = await read(); await act(); await page.waitForTimeout(wait); const b = await read(); return [(b.TaskDuration - a.TaskDuration) * 1000, (b.ScriptDuration - a.ScriptDuration) * 1000]; };
  const [start, script] = await cost(async () => { await page.evaluate(() => document.querySelector('.next-session-actions button').click()); await page.locator('.movement-card').first().waitFor(); }, 1500);
  out[side].start.push(start); out[side].script.push(script);
  console.log(round, side, Math.round(start));
  for (const set of [1, 2]) out[side].tick.push((await cost(() => page.evaluate((n) => document.querySelector(`.movement-card [aria-label="Complete set ${n}"]`).click(), set), 1500))[0]);
  } catch (e) { console.log(round, side, 'skipped:', String(e.message).split('\n')[0]); }
}
const med = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
for (const k of ['start', 'script', 'tick']) for (const side of ['base', 'mine']) console.log(side.padEnd(5), k.padEnd(7), 'median', Math.round(med(out[side][k])), 'ms CPU, n', out[side][k].length, '|', out[side][k].map(Math.round).join(' '));
await s.base.close(); await s.mine.close();

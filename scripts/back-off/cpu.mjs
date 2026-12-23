// Main-thread CPU time (thread ticks, so waiting for a busy core is not counted) and style/layout passes per tap.
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [, , rounds = '4'] = process.argv; const all = { base: { tick: [], add: [], style: [], layout: [] }, mine: { tick: [], add: [], style: [], layout: [] } };
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
for (let round = 0; round < Number(rounds); round += 1) for (const [side, port] of round % 2 ? [['mine', 8280], ['base', 8279]] : [['base', 8279], ['mine', 8280]]) {
  const { page, context, base, close } = await open({ port, account: 'sample-regular', device: '390x844' }); page.setDefaultTimeout(120000);
  const live = await (await context.request.get(`${base}/api/active-workout`)).json();
  if (live.draft) await context.request.put(`${base}/api/active-workout`, { headers: { origin: base }, data: { revision: live.revision, base: live.draft, draft: null } });
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload();
  await page.addLocatorHandler(page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); });
  await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 4000);
  await page.locator('.next-session-actions button').first().click(); await page.locator('.movement-card').first().waitFor(); await page.waitForTimeout(4000);
  const cdp = await context.newCDPSession(page); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  const read = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const cost = async (act) => { const a = await read(); await act(); await page.waitForTimeout(2500); const b = await read(); return { cpu: (b.TaskDuration - a.TaskDuration) * 1000, style: b.RecalcStyleCount - a.RecalcStyleCount, layout: b.LayoutCount - a.LayoutCount }; };
  const round1 = { tick: [], add: [] };
  for (const card of [0, 1]) for (const set of [2, 3, 4]) { const r = await cost(() => page.locator('.movement-card').nth(card).getByRole('button', { name: `Complete set ${set}`, exact: true }).click()); round1.tick.push(r.cpu); all[side].style.push(r.style); all[side].layout.push(r.layout); }
  for (let n = 0; n < 3; n += 1) round1.add.push((await cost(() => page.locator('.movement-card').nth(1).locator('.add-set-button').click())).cpu);
  all[side].tick.push(...round1.tick); all[side].add.push(...round1.add);
  console.log(round, side, 'tick', round1.tick.map(Math.round).join(' '), '| add', round1.add.map(Math.round).join(' ')); await close();
}
for (const side of ['base', 'mine']) console.log(side, 'tick median', Math.round(median(all[side].tick)), 'n', all[side].tick.length, '| add median', Math.round(median(all[side].add)), 'n', all[side].add.length, '| style passes', median(all[side].style), 'layouts', median(all[side].layout));

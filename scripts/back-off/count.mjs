// Style and layout passes per tap, with what the logger shows. same: every last set equal (both builds suggest the same rows).
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [, , side, port, mode, rounds = '1'] = process.argv;
for (let round = 0; round < Number(rounds); round += 1) {
  const { page, context, base, close } = await open({ port: Number(port), account: 'sample-regular', device: '390x844' }); page.setDefaultTimeout(60000);
  const put = (url, data) => context.request.put(`${base}${url}`, { headers: { origin: base }, data });
  const live = await (await context.request.get(`${base}/api/active-workout`)).json();
  if (live.draft) await put('/api/active-workout', { revision: live.revision, base: live.draft, draft: null });
  if (mode === 'same') {
    const { setLastTime } = await import('./scenario.mjs'); const S = (weight_kg, reps, set_type = 'normal') => ({ weight_kg, reps, set_type, warmup: set_type === 'warmup', rest_seconds: 120, completed: true });
    await setLastTime(context, base, { 'Back Squat': [S(60, 8, 'warmup'), S(100, 8), S(100, 8), S(100, 8)], 'Romanian Deadlift': [S(60, 8, 'warmup'), S(80, 10), S(80, 10), S(80, 10)], 'Leg Press': [S(160, 8), S(160, 8), S(160, 8)] });
  }
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload();
  await page.addLocatorHandler(page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); });
  await page.locator('.next-session-actions button').first().waitFor(); await dismissPrompts(page, 3000); await page.waitForTimeout(6000);
  await page.locator('.next-session-actions button').first().click(); await page.locator('.movement-card').first().waitFor(); await page.waitForTimeout(3000);
  const cdp = await context.newCDPSession(page); await cdp.send('Performance.enable');
  const read = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const a0 = await read(); await page.waitForTimeout(2500); const b0 = await read();
  console.log(side, 'idle 2.5 s: style', b0.RecalcStyleCount - a0.RecalcStyleCount, 'layout', b0.LayoutCount - a0.LayoutCount);
  for (const card of [0, 1]) for (const set of [2, 3, 4]) {
    const button = page.locator('.movement-card').nth(card).getByRole('button', { name: `Complete set ${set}`, exact: true }); if (!(await button.count())) continue;
    await button.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
    const a = await read(); await button.click(); await page.waitForTimeout(2500); const b = await read();
    const shown = await page.evaluate((c) => ({ rows: JSON.parse(localStorage.getItem('gym-video-logger.active-workout.v1')).movements[c].sets.map((s) => `${s.weight_kg}x${s.reps}${s.completed ? '*' : ''}`).join(' '), badges: document.querySelectorAll('.movement-card .record-badge, .movement-card [class*="pr-badge"], .completed-set-value [class*="record"]').length, toasts: document.querySelectorAll('.toast, [class*="record-toast"]').length }), card);
    console.log(side, `ex${card + 1} set${set}`, 'style', b.RecalcStyleCount - a.RecalcStyleCount, 'layout', b.LayoutCount - a.LayoutCount, '|', shown.rows, '| badges', shown.badges, 'toasts', shown.toasts);
  }
  await close();
}

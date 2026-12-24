// A realistic lower-body day: last time's sets are set through the API on this server's private copy.
import { open, CORE, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
import { mkdirSync } from 'node:fs';
const [port, label, devices = CORE.join(','), scheme = 'light'] = process.argv.slice(2);
const OUT = '/tmp/relay-review/media/back-off'; mkdirSync(OUT, { recursive: true });
const S = (weight_kg, reps, set_type = 'normal', rest_seconds = 120) => ({ weight_kg, reps, set_type, warmup: set_type === 'warmup', rest_seconds, completed: true });
export const LAST = {
  'Back Squat': [S(60, 8, 'warmup', 90), S(100, 8, 'normal', 180), S(90, 10), S(90, 10)],
  'Romanian Deadlift': [S(80, 10), S(80, 10), S(80, 10)],
  'Leg Press': [S(120, 12), S(140, 10), S(160, 8)],
};
export async function setLastTime(context, base, last = LAST) {
  const get = async (p) => (await context.request.get(base + p)).json();
  const d = await get('/api/dashboard'); const plan = d.recommendation.routine_day.movements;
  const w = (await get('/api/workouts?limit=1'))[0];
  const movements = Object.entries(last).map(([name, sets]) => ({ exercise_id: plan.find((m) => m.exercise.name === name).exercise_id, notes: null, machine_photo_ids: [], machine_settings: [], superset_key: null, sets }));
  const answer = await context.request.put(`${base}/api/workouts/${w.id}`, { headers: { origin: base }, data: { name: w.name, workout_date: w.workout_date, category: w.category, workout_type_id: w.workout_type_id, notes: w.notes, duration_minutes: w.duration_minutes, start_time: w.start_time, end_time: w.end_time, movements } });
  if (!answer.ok()) throw new Error(`${answer.status()} ${await answer.text()}`);
}
export const draftSets = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('gym-video-logger.active-workout.v1') ?? 'null')?.movements.slice(0, 3).map((m) => m.sets.map((s) => `${s.weight_kg ?? '-'}x${s.reps}${s.completed ? '*' : ''}`).join(' ')));
export async function setWeight(card, set, value) {
  await card.getByRole('button', { name: `Edit weight for set ${set}` }).click();
  const field = card.locator('.set-editor [data-set-field="weight"]'); await field.fill(value); await field.press('Tab');
}
if (process.argv[1].endsWith('scenario.mjs')) for (const device of devices.split(',')) {
  const { page, context, base, problems, close } = await open({ port: Number(port), account: 'sample-regular', device, context: { colorScheme: scheme } });
  page.setDefaultTimeout(120000);
  await page.addLocatorHandler(page.locator('dialog.weekly-review-popup[open], dialog.unlock-spotlight[open]'), async () => { await page.keyboard.press('Escape'); });
  await context.request.get(`${base}/api/active-workout`).then(async (r) => { const live = await r.json(); if (live.draft) await context.request.put(`${base}/api/active-workout`, { headers: { origin: base }, data: { revision: live.revision, base: live.draft, draft: null } }); });
  await setLastTime(context, base);
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.includes('active-workout')) localStorage.removeItem(k); }); await page.reload(); await page.locator('.next-session-actions button').first().waitFor();
  await dismissPrompts(page, 4000);
  await page.locator('.next-session-actions button').first().click();
  await page.locator('.movement-card').first().waitFor(); await page.waitForTimeout(1500);
  const suffix = scheme === 'dark' ? '-dark' : '';
  const shot = (state) => page.screenshot({ path: `${OUT}/logger-back-off-${state}-${label}${suffix}-${device}.png` });
  console.log(device, label, 'start', JSON.stringify(await draftSets(page)));
  await shot('start');
  const card = page.locator('.movement-card').first();
  // Top set: 102.5 kg today, then tick it.
  await setWeight(card, 2, '102.5');
  await card.getByRole('button', { name: 'Complete set 2' }).click(); await page.waitForTimeout(1200);
  console.log(device, label, 'top set ticked at 102.5', JSON.stringify(await draftSets(page)));
  await shot('top-set-ticked');
  await setWeight(card, 3, '92.5');
  await card.getByRole('button', { name: 'Complete set 3' }).click(); await page.waitForTimeout(800);
  console.log(device, label, 'back-off ticked at 92.5', JSON.stringify(await draftSets(page)));
  const second = page.locator('.movement-card').nth(1);
  await second.scrollIntoViewIfNeeded();
  await setWeight(second, 1, '82.5');
  await second.getByRole('button', { name: 'Complete set 1' }).click(); await page.waitForTimeout(500);
  await second.getByRole('button', { name: 'Complete set 2' }).click(); await page.waitForTimeout(800);
  console.log(device, label, 'straight sets +2.5', JSON.stringify(await draftSets(page)));
  await shot('straight-sets');
  if (process.argv[6] === 'sweep') {
    const sizes = [...Array.from({ length: 13 }, (_, i) => [320 + i * 10, 844]), [320, 568], [344, 882], [375, 667], [402, 874], [412, 915], [690, 829], [384, 832], [393, 852], [466, 678], [669, 951], [1440, 900]];
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(400);
      const odd = await page.evaluate(() => { const over = document.documentElement.scrollWidth - innerWidth; const wrapped = [...document.querySelectorAll('.completed-set-value')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent); return { over, wrapped }; });
      console.log('sweep', `${width}x${height}`, JSON.stringify(odd));
      if ([320, 690, 1440].includes(width)) await page.screenshot({ path: `/tmp/relay-review/back-off/sweep-${label}-${width}x${height}.png` });
    }
  }
  console.log(device, label, 'overflow', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 'problems', JSON.stringify(problems));
  await close();
}

// A session typed in later, the way a member does it: the live logger with its Date field.
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const out = '/tmp/relay-review/same-day-order';
for (const [port, tag] of [[8411, process.argv[2] ?? 'change']]) {
  const base = `http://127.0.0.1:${port}`, headers = { Origin: base };
  // the clock of the phone: 08:30 today
  const { page, close, problems } = await open({ port, device: '390x844' });
  page.setDefaultTimeout(10000);
  const req = page.request;
  const today = new Date().toISOString().slice(0, 10), y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  let ex = await req.post(`${base}/api/exercises`, { headers, data: { name: 'Zottman Curl test', category: 'pull', kind: 'strength', muscle_group: 'Biceps', equipment: 'Dumbbell' } });
  ex = ex.ok() ? await ex.json() : (await (await req.get(`${base}/api/exercises`)).json()).find((e) => e.name === 'Zottman Curl test');
  const post = async (name, start, end, kg) => { const r = await req.post(`${base}/api/workouts`, { headers, data: { name, workout_date: y, category: 'pull', start_time: start, end_time: end, movements: [{ exercise_id: ex.id, sets: [{ reps: 8, weight_kg: kg, completed: true }] }] } }); if (!r.ok()) console.log(r.status(), await r.text()); return r.json(); };
  // yesterday's morning session, logged live yesterday: starts just after the time of day it is now
  const now = new Date(); const hh = String(Math.min(22, now.getHours() + 2)).padStart(2, '0');
  await post('Morning', `${hh}:00`, `${hh}:45`, 10);
  await page.reload(); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(2500); await dismissPrompts(page, 4000);
  try {
    await page.locator('.app-tab-start:visible').first().click(); await page.waitForTimeout(500);
    await page.locator('.start-menu-option[aria-label="Empty workout"]').click();
    await page.locator('.live-workout-sheet').waitFor(); await page.waitForTimeout(1000); await dismissPrompts(page, 600);
    const search = page.locator('input[placeholder*="earch"]:visible');
    if (!(await search.count())) { await page.getByRole('button', { name: /add exercise/i }).first().click(); await page.waitForTimeout(700); }
    await page.locator('input[placeholder*="earch"]:visible').last().fill('Zottman'); await page.waitForTimeout(700);
    await page.locator('button:visible', { hasText: 'Zottman Curl test' }).last().click(); await page.waitForTimeout(900);
    const add = page.getByRole('button', { name: /^Add (1|selected|exercise)/i }); if (await add.count()) { await add.last().click(); await page.waitForTimeout(1000); }
    const date = page.locator('.live-workout-sheet input[type="date"]');
    if (!(await date.first().isVisible())) { await page.getByRole('button', { name: /workout details/i }).first().click(); await page.waitForTimeout(500); }
    await date.first().fill(y);
    console.log(tag, 'time fields in the logger:', await page.locator('.live-workout-sheet input[type="time"]').count());
    await page.screenshot({ path: `${out}/typed-${tag}-details.png` });
    const inputs = page.locator('.live-workout-sheet input:visible');
    console.log((await inputs.evaluateAll((els) => els.map((e) => `${e.getAttribute('aria-label')}=${e.value || e.placeholder}`))).join(' | '));
    if (process.env.DUMP) console.log((await page.locator('.live-workout-sheet button:visible').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || e.innerText.replace(/\s+/g, ' ')))).join(' | '));
    await page.locator('.live-workout-sheet button[aria-label*="set 1" i][aria-label*="omplete" i]:visible').first().click(); await page.waitForTimeout(600);
    await page.getByRole('button', { name: /finish/i }).last().click(); await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/typed-${tag}-finish.png` });
    const again = page.locator('dialog[open], [role="dialog"]').getByRole('button', { name: /finish|save/i }); if (await again.count()) { console.log('dialog', await again.allInnerTexts()); }
    await page.waitForTimeout(3500); await page.screenshot({ path: `${out}/typed-${tag}-done.png` });
  } catch (e) { console.log(tag, e.message.slice(0, 400)); await page.screenshot({ path: `${out}/typed-${tag}-fail.png` }); }
  const saved = (await (await req.get(`${base}/api/workouts`)).json()).filter((w) => w.workout_date === y).map((w) => `${w.name} start ${w.start_time} saved ${w.created_at} ${w.movements[0].sets[0].weight_kg} kg`);
  console.log(tag, 'yesterday, newest first:', saved);
  const b = (await (await req.get(`${base}/api/exercise-history-baselines?before=${today}`)).json()).find((r) => r.exercise_id === ex.id);
  console.log(tag, 'last time (server):', b.latest.workout_name, b.latest.sets.map((s) => s.weight_kg), problems);
  await close();
}

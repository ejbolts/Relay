// Upper at 17:00, then a run from the cardio form. walk.mjs <port> <tag> <date of the phone> [offline] [device]
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, tag, day, how, device = '390x844'] = process.argv.slice(2); const base = `http://127.0.0.1:${port}`; const headers = { Origin: base };
const { page, close, problems } = await open({ port, account: 'sample-new', device });
page.setDefaultTimeout(9000); const req = page.request; const say = (...a) => console.log(tag, ...a);
const ok = async (r) => { if (!r.ok()) say(r.url(), r.status(), (await r.text()).slice(0, 200)); return r.json().catch(() => null); };
for (const w of await ok(await req.get(`${base}/api/workouts`))) await req.delete(`${base}/api/workouts/${w.id}`, { headers });
await ok(await req.put(`${base}/api/training-split`, { headers, data: { name: 'Three days', enabled: true, start_date: day, progression: 'workouts', steps: ['upper', 'cardio', 'lower'].map((id) => ({ workout_type_id: id })) } }));
const list = await ok(await req.get(`${base}/api/exercises`)); const press = list.find((e) => e.name === 'Barbell Bench Press');
await ok(await req.post(`${base}/api/workouts`, { headers, data: { name: 'Upper body', workout_date: day, category: 'upper', start_time: '17:00', end_time: '17:45', movements: [{ exercise_id: press.id, sets: [{ reps: 8, weight_kg: 50, completed: true }] }] } }));
await page.clock.install({ time: new Date(`${day}T19:00:00`) });
await page.reload(); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(3000); await dismissPrompts(page, 3000);
const card = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ').match(/(Up next|Done today|Done yesterday).{0,130}/)?.[0];
say('after Upper:', await card());
try {
  await page.locator('.app-tab', { hasText: 'Training' }).first().click(); await page.waitForTimeout(1200);
  if (process.env.DUMP) say(await page.locator('main button:visible').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label') || x.innerText?.slice(0, 30)).join(' | ')));
  await page.getByRole('tab', { name: 'Exercises' }).or(page.getByRole('button', { name: 'Exercises', exact: true })).first().click(); await page.waitForTimeout(1500); await dismissPrompts(page, 500);
  await page.locator('main').getByRole('button', { name: 'Cardio', exact: true }).or(page.locator('main').getByRole('radio', { name: 'Cardio', exact: true })).or(page.locator('main').getByRole('tab', { name: 'Cardio', exact: true })).first().click(); await page.waitForTimeout(900);
  if (how === 'offline') { await page.context().setOffline(true); await page.waitForTimeout(800); }
  await page.locator('.exercise-library-add').first().click(); await page.waitForTimeout(600);
  await page.getByRole('menuitem', { name: /log cardio session/i }).or(page.getByRole('button', { name: /log cardio session/i })).first().click(); await page.waitForTimeout(1500);
  if (process.env.DUMP) say(await page.locator('input:visible, select:visible, button:visible').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label') || x.name || x.innerText?.slice(0, 20)).join(' | ')));
  const minutes = page.getByLabel(/duration|minutes/i).and(page.locator('input:visible')).first(); await minutes.fill('25');
  await page.screenshot({ path: `final/walk-${tag}-form.png` });
  await page.getByRole('button', { name: /^(save|log|add).*(cardio|session)?/i }).last().click(); await page.waitForTimeout(3500); await dismissPrompts(page, 800);
} catch (e) { say(e.message.slice(0, 300)); await page.screenshot({ path: `final/walk-${tag}-fail.png` }); }
await page.keyboard.press('Escape'); await page.locator('.app-tab').first().click().catch(() => {}); await page.waitForTimeout(1500);
say(how === 'offline' ? 'after the run, no signal:' : 'after the run:', await card()); await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(3500); await page.screenshot({ path: `final/walk-${tag}.png` });
if (how === 'offline') { await page.context().setOffline(false); await page.evaluate(() => dispatchEvent(new Event('online'))); await page.waitForTimeout(7000); say('with signal again:', await card()); await page.screenshot({ path: `final/walk-${tag}-online.png` }); }
say('saved:', (await ok(await req.get(`${base}/api/workouts`))).map((w) => `${w.name} ${w.workout_date} ${w.start_time}`), 'server:', (await ok(await req.get(`${base}/api/dashboard?on_date=${day}`))).recommendation.category, problems);
await close();

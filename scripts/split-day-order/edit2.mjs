// The run (no time) after Upper 17:00 is there; set its start time to 07:00 in Edit, as the release line advises.
import { open, dismissPrompts } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const port = 8411, day = '2026-12-25', base = `http://127.0.0.1:${port}`, headers = { Origin: base };
const { page, close } = await open({ port, account: 'sample-new', device: '390x844' }); page.setDefaultTimeout(8000); const req = page.request;
for (const w of await (await req.get(`${base}/api/workouts`)).json()) await req.delete(`${base}/api/workouts/${w.id}`, { headers });
await req.put(`${base}/api/training-split`, { headers, data: { name: 'My split', enabled: true, start_date: day, progression: 'workouts', steps: ['upper', 'cardio', 'lower'].map((id) => ({ workout_type_id: id })) } });
const ex = await (await req.get(`${base}/api/exercises`)).json(); const press = ex.find((e) => e.name === 'Barbell Bench Press'), run = ex.find((e) => e.kind === 'cardio');
await req.post(`${base}/api/workouts`, { headers, data: { name: 'Upper body', workout_date: day, category: 'upper', start_time: '17:00', end_time: '17:45', movements: [{ exercise_id: press.id, sets: [{ reps: 8, weight_kg: 50, completed: true }] }] } });
await req.post(`${base}/api/workouts`, { headers, data: { name: 'Morning run', workout_date: day, category: 'cardio', duration_minutes: 25, movements: [{ exercise_id: run.id, sets: [{ duration_seconds: 1500, completed: true }] }] } });
await page.clock.install({ time: new Date(`${day}T19:00:00`) }); await page.reload(); await page.locator('.app-tab').first().waitFor(); await page.waitForTimeout(2500); await dismissPrompts(page, 2000);
const card = async () => (await page.locator('main').innerText()).replace(/\s+/g, ' ').match(/(Up next|Done today).{0,60}/)?.[0]; console.log('before edit:', await card());
try {
  await page.locator('.app-tab', { hasText: 'Training' }).first().click(); await page.waitForTimeout(1200); await dismissPrompts(page, 400);
  await page.getByText('Morning run').first().click(); await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /^edit/i }).first().click(); await page.waitForTimeout(1500);
  const times = page.locator('input[type=time]:visible'); console.log('time fields', await times.count());
  if (!(await times.count())) console.log(await page.locator('button:visible,input:visible').evaluateAll((e) => e.map((x) => x.getAttribute('aria-label') || x.innerText?.slice(0, 25)).join(' | ')));
  await times.nth(0).fill('07:00'); await times.nth(1).fill('07:25').catch(() => {}); await page.screenshot({ path: '/tmp/relay-review/split-day-order/edit-form.png' });
  await page.getByRole('button', { name: /^(save|update)/i }).last().click(); await page.waitForTimeout(3000); await dismissPrompts(page, 600);
} catch (e) { console.log(e.message.slice(0, 200)); await page.screenshot({ path: '/tmp/relay-review/split-day-order/edit-fail.png' }); }
await page.keyboard.press('Escape'); await page.locator('.app-tab').first().click().catch(() => {}); await page.waitForTimeout(3000); console.log('after edit:', await card()); await page.screenshot({ path: '/tmp/relay-review/split-day-order/edit-after.png' });
console.log((await (await req.get(`${base}/api/workouts`)).json()).map((w) => w.name + ' ' + w.start_time).join(', ')); await close();

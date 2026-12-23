// Log a long run, see its record popup, open Running and a lift, change the distance, delete the run. ui.mjs <port> <label> <account> <size>
import { dismissPrompts, open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [port, label, account = 'sample-heavy', size = '390x844'] = process.argv.slice(2);
const { page, problems, close, context, base } = await open({ port: Number(port), account, device: size });
const calls = [];
// Award and weekly-review popups show whenever they are ready, on both builds.
await page.addLocatorHandler(page.locator('dialog.unlock-spotlight[open], dialog.weekly-review-popup[open]'), async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(300); });
page.on('requestfinished', async (request) => {
  const path = request.url().split('/api/')[1];
  if (path && /^(cardio|personal-records|progress)/.test(path)) calls.push(`${request.method()} ${path.split('?')[0]}?${(path.split('?')[1] ?? '').replace(/[0-9a-f-]{36}/g, 'ID')} ${Math.round(request.timing().responseEnd)} ms`);
});
const wait = (ms) => page.waitForTimeout(ms);
const shot = (name) => page.screenshot({ path: `/tmp/relay-review/media/narrow-records/server-${name}-${label}-${size}.png` });
const records = async (query) => (await (await context.request.get(`${base}/api/personal-records?${query}include_blocks=true&include_fresh_start=true`)).json()).map((r) => `${r.exercise_name} ${r.record_type} ${r.value} ${r.unit} ${r.scope}`);
// The sample accounts' cardio is logged on its own, so a first run as a workout sets the baseline.
const running = (await (await context.request.get(`${base}/api/exercises`)).json()).find((e) => e.name === 'Running').id;
const day = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
const first = await context.request.post(`${base}/api/cardio`, { data: { session_date: day, activity_type: 'Running', exercise_id: running, duration_minutes: 30, distance_km: 5 } });
console.log('baseline run', first.status());
await dismissPrompts(page, 6000);
await page.locator('.app-tab', { hasText: 'Training' }).first().click();
await page.getByRole('tab', { name: 'Sessions' }).click();
await wait(600);
await page.locator('button:visible', { hasText: 'Log cardio' }).first().click();
const field = (name) => page.locator('.cardio-fields label', { hasText: name });
await field('Activity').locator('select').selectOption({ label: 'Running' });
await field('Minutes').locator('input').fill('70');
await field('Distance').locator('input').fill('14');
calls.length = 0;
const answered = page.waitForResponse((r) => r.url().endsWith('/api/cardio') && r.request().method() === 'POST');
const started = Date.now();
await page.locator('button', { hasText: 'Add cardio session' }).click();
const saved = await (await answered).json();
await page.locator('.toast').first().waitFor();
await page.locator('.toast', { hasText: /record|PR|saved/i }).first().waitFor();
console.log(label, account, size, 'popup after', Date.now() - started, 'ms:', (await page.locator('.toast').first().innerText()).replace(/\s+/g, ' '));
await shot('cardio-saved');
await wait(2000);
await dismissPrompts(page, 5000); // The same run unlocks awards on both.
console.log('requests', calls);
console.log('records of the run', await records(`workout_id=${saved.source_workout_id}&`));
await page.getByRole('tab', { name: 'Exercises' }).click();
await wait(900);
calls.length = 0;
await page.locator('.exercise-list-open:visible').first().click();
await wait(1800);
await shot('exercise');
console.log('opening an exercise asks for', calls);
const total = (await records('')).length;
const patched = await context.request.patch(`${base}/api/cardio/${saved.id}/metrics`, { data: { distance_km: 1 } });
console.log('shorter run', patched.status(), await records(`workout_id=${saved.source_workout_id}&`), 'all records', total, '->', (await records('')).length);
const gone = await context.request.delete(`${base}/api/workouts/${saved.source_workout_id}`);
console.log('deleted', gone.status(), 'all records', (await records('')).length, 'problems', problems);
await close();

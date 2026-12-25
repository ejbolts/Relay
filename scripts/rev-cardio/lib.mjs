import { open, PASSWORD } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
export { open, PASSWORD };
export const OUT = '/tmp/relay-review/rev-cardio/';
export async function api(s, method, path, data) {
  const r = await s.context.request.fetch(s.base + '/api' + path, { method, data, headers: { origin: s.base } });
  const t = await r.text();
  let b; try { b = JSON.parse(t); } catch { b = t; }
  return { status: r.status(), body: b };
}
export const blank = { reps: null, partial_reps: null, assisted_reps: null, weight_kg: null, rpe: null, rest_seconds: null, duration_seconds: null, distance_km: null, calories_kcal: null, average_heart_rate_bpm: null, incline_percent: null, steps_per_minute: null, speed_kph: null, notes: null, completed: true };
export const set = (o) => ({ ...blank, ...o });
export async function exercises(s) {
  const r = await api(s, 'GET', '/exercises');
  return Array.isArray(r.body) ? r.body : r.body.exercises;
}
export async function make(s, o) {
  const r = await api(s, 'POST', '/workouts', { name: 'Review', workout_date: '2026-12-25', category: 'cardio', notes: null, duration_minutes: null, start_time: null, end_time: null, client_session_id: crypto.randomUUID(), ...o });
  if (r.status !== 201) throw new Error(r.status + JSON.stringify(r.body).slice(0, 500));
  return r.body;
}
export const get = async (s, id) => (await api(s, 'GET', '/workouts/' + id)).body;
/** Opens the editor of the workout with this name from Training. */
export async function edit(s, name, { reload = true } = {}) {
  const p = s.page;
  if (reload) { await p.goto(s.base + '/#training'); await p.reload(); }
  await p.locator('.app-tab', { hasText: 'Training' }).first().click();
  await p.waitForTimeout(500);
  const card = p.locator('.history-workout-card, article, li, details, section').filter({ hasText: name }).last();
  await p.getByText(name).locator('visible=true').first().click({ timeout: 15000 });
  await p.waitForTimeout(500);
  await p.locator('.workout-actions button', { hasText: 'Edit' }).locator('visible=true').last().click({ timeout: 15000 });
  await p.locator('.logger-screen').waitFor();
  await p.waitForTimeout(500);
}
export const vals = (p) => p.evaluate(() => [...document.querySelectorAll('.logger-screen input, .logger-screen select, .logger-screen textarea')].filter(e => e.offsetParent && e.type !== 'file').map(e => (e.getAttribute('aria-label') || e.closest('label')?.innerText?.split('\n')[0]) + '=' + e.value));
export async function save(s) {
  await s.page.locator('.logger-screen button', { hasText: /^Save/ }).first().click();
}
/** Closes award popups whenever they cover something. */
export async function guard(s) {
  s.page.setDefaultTimeout(6000);
  const d = s.page.locator('dialog.unlock-spotlight[open]');
  await s.page.addLocatorHandler(d, async () => {
    for (let n = 0; n < 12 && (await d.count()); n++) { await d.locator('button').last().click({ force: true, timeout: 1500 }).catch(() => {}); await s.page.waitForTimeout(250); }
  }, { noWaitAfter: true });
}
process.on('uncaughtException', (e) => { console.log('FAIL ' + String(e.message).split('\n').slice(0, 6).join(' | ').slice(0, 500)); process.exit(1); });
export async function pick(p, nm) {
  await p.locator('.logger-screen button', { hasText: 'Add exercise' }).locator('visible=true').click(); await p.waitForTimeout(700);
  await p.locator('input[placeholder*="earch" i]:visible, input[aria-label*="earch" i]:visible').first().fill(nm); await p.waitForTimeout(500);
  await p.locator('.exercise-option-select', { hasText: nm }).locator('visible=true').first().click(); await p.waitForTimeout(400);
  const add = p.locator('dialog button, [role="dialog"] button').filter({ hasText: /^(Add|Done|Select)/ }).locator('visible=true');
  if (await add.count()) await add.last().click({ timeout: 3000 }); await p.waitForTimeout(700);
}

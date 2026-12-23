// Puts a cardio session in the finished-workout queue while offline, then reconnects: how many arrive, and what Home/Training show.
import { launch, phone } from '/tmp/relay-review/b-browser/benchlib.mjs';
const b = await launch(); const p = await phone(b, 8267, 'sample-regular', { init: `localStorage.setItem('x','')` }); const { page, context } = p;
await page.goto(p.base); await page.waitForSelector('.app-tab', { timeout: 60000 }); await page.waitForTimeout(9000);
const shut = async () => { for (let i = 0; i < 6; i += 1) { await page.evaluate(() => { const d = [...document.querySelectorAll('.popup-dialog[open]')].at(-1); d?.querySelector('.popup-dialog-close, .popup-primary-action')?.click(); }); await page.waitForTimeout(400); } };
await shut();
const count = () => page.evaluate(async () => { const w = await (await fetch('/api/workouts')).json(); const c = await (await fetch('/api/cardio')).json(); return [w.length, (c.sessions ?? c).length]; });
const before = await count();
const { user, ex } = await page.evaluate(async () => ({ user: (await (await fetch('/api/auth/me')).json()), ex: (await (await fetch('/api/exercises')).json()).find((e) => e.kind === 'cardio' && e.name === 'Cycling') }));
const uid = user.id ?? user.user?.id; console.log('user', !!uid, ex.name);
await context.setOffline(true);
await page.evaluate(({ uid, ex }) => {
  const id = crypto.randomUUID(), at = Date.now(), d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const set = { reps: null, weight_kg: null, rpe: null, rest_seconds: null, duration_seconds: 1920, distance_km: 12.4, calories_kcal: 310, average_heart_rate_bpm: 131, speed_kph: 23.2, notes: null, completed: true };
  const item = { version: 1, clientSessionId: id, startedAt: at, updatedAt: at, name: `${ex.name} cardio`, workoutDate: day, category: 'cardio', notes: '', movements: [{ key: 'm', exerciseId: ex.id, notes: '', machinePhotoIds: [], supersetKey: null, sets: [{ key: 's', ...set }] }],
    pendingSave: { userId: uid, finishedAt: at, workoutId: null, payload: { client_session_id: id, name: `${ex.name} cardio`, workout_date: day, category: 'cardio', workout_type_id: null, notes: null, duration_minutes: 32, start_time: null, end_time: null, movements: [{ exercise_id: ex.id, notes: null, machine_photo_ids: [], sets: [set] }] } } };
  const q = JSON.parse(localStorage.getItem('gym-video-logger.finished-workouts.v1') ?? '{"version":1,"items":[]}'); q.items.push(item);
  localStorage.setItem('gym-video-logger.finished-workouts.v1', JSON.stringify(q)); window.dispatchEvent(new Event('relay:finished-workouts-change'));
}, { uid, ex });
await page.waitForTimeout(4000);
const text = () => page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => !e.children.length && e.checkVisibility() && /waiting|sync|saved on|offline|Cycling/i.test(e.textContent)).map((e) => e.textContent.trim()).slice(0, 12));
console.log('offline, Home says', await text()); await page.screenshot({ path: '/tmp/relay-review/a-ch2/inj-home.png' });
await page.evaluate(() => [...document.querySelectorAll('.app-tab')].find((b) => b.textContent.trim() === 'Training').click()); await page.waitForTimeout(5000);
console.log('offline, Training says', await text()); await page.screenshot({ path: '/tmp/relay-review/a-ch2/inj-training.png' });
console.log('live workout open?', await page.evaluate(() => !!document.querySelector('.workout-browser')?.checkVisibility()));
await context.setOffline(false); await page.waitForTimeout(15000);
console.log('left in queue', await page.evaluate(() => localStorage.getItem('gym-video-logger.finished-workouts.v1')?.length ?? 0), 'before', before, 'after', await count(), p.errors);
await page.evaluate(async () => { const w = (await (await fetch('/api/workouts')).json()).filter((x) => x.name === 'Cycling cardio' && x.duration_minutes === 32); for (const x of w) await fetch('/api/workouts/' + x.id, { method: 'DELETE' }); });
await b.close();

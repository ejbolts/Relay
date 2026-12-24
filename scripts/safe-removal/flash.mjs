// flash.mjs <port>: does the question flash up when both phones hold the same sets? was shots.mjs <port> <out prefix: before|after> <scenarios,…> <full|core>: the question about two devices, driven in the running app.
import { api, reset, go, KEY } from '../rev/lib.mjs';
import { writeFileSync } from 'node:fs';
import { measure } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-measure.mjs';
const [port] = process.argv.slice(2);
const media = '/tmp/relay-review/media/question-differs', own = '/tmp/relay-review/safe-removal/d21';
const c = await api(+port);
const all = await (await c.get('/api/exercises?limit=1000', { timeout: 120000 })).json(); const list = Array.isArray(all) ? all : (all.items ?? all.exercises);
const id = (name) => { const e = list.find((x) => x.name === name); if (!e) throw new Error(`no ${name}`); return e.id; };
const LONG = list.filter((x) => /strength/i.test(x.kind) && !/^(Barbell Bench|Triceps Push)/.test(x.name)).sort((a, b) => b.name.length - a.name.length)[0].name;
let n = 0;
const set = (weight_kg, reps, more = {}) => ({ key: `set-${++n}`, reps, weight_kg, rpe: null, rest_seconds: 120, duration_seconds: null, distance_km: null, calories_kcal: null, average_heart_rate_bpm: null, incline_percent: null, steps_per_minute: null, speed_kph: null, bodyweight_kg: null, percentile: null, target_reps: null, warmup: false, set_type: 'normal', failed: false, notes: null, completed: true, fromPrevious: false, ...more });
const move = (name, ...sets) => ({ key: `move-${++n}`, exerciseId: id(name), notes: '', machinePhotoIds: [], supersetKey: null, isComplete: false, sets });
const workout = (movements, more = {}) => ({ version: 1, clientSessionId: crypto.randomUUID(), startedAt: Date.now() - 35 * 60e3, updatedAt: Date.now(), lastActiveAt: Date.now(), name: 'Push day', workoutDate: new Date().toISOString().slice(0, 10), category: 'push', workoutTypeId: null, workoutTypeExplicit: true, notes: '', movements, ...more });
const put = async (draft, replace) => { const now = await (await c.get('/api/active-workout')).json(); const r = await c.put('/api/active-workout', { data: { revision: now.revision, base: now.draft, draft, ...(replace && { replace }) } }); const j = await r.json(); if (!r.ok() || j.conflict) throw new Error(`put ${r.status()} ${JSON.stringify(j).slice(0, 200)}`); return j; };
const finish = async (draft) => { const { revision } = await (await c.get('/api/active-workout')).json(); const r = await c.post('/api/workouts', { data: { client_session_id: draft.clientSessionId, active_workout_session_id: draft.clientSessionId, active_workout_revision: revision, name: draft.name, workout_date: draft.workoutDate, category: draft.category, workout_type_id: null, notes: null, duration_minutes: 35, start_time: null, end_time: null, movements: draft.movements.map((m) => ({ exercise_id: m.exerciseId, notes: null, machine_photo_ids: [], machine_settings: [], superset_key: null, sets: m.sets.map(({ key, fromPrevious, ...s }) => s) })) } }); if (!r.ok()) throw new Error(`finish ${r.status()} ${(await r.text()).slice(0, 300)}`); };
const START = () => workout([move('Barbell Bench Press', set(80, 8), set(80, 8)), move('Lateral Raise', set(12.5, 12))]);
const clone = (d) => structuredClone(d);

for (const how of ['same', 'more']) for (const live of [false, true]) {
  await reset(+port); const r = await go({ port: +port }); const { page } = r;
  const start = START(); await put(start); await page.reload();
  await page.waitForFunction(([k, s]) => localStorage.getItem(k)?.includes(s), [KEY, start.clientSessionId]); await page.waitForTimeout(1500);
  await page.route(/\/api\/active-workout/, (route) => route.abort('internetdisconnected'));
  const mine = clone(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)); const theirs = clone(mine);
  mine.movements[0].sets.push(set(82.5, 6)); theirs.movements[0].sets.push(set(82.5, 6)); if (how === 'more') mine.movements[0].sets.push(set(82.5, 5));
  await page.addInitScript(([k, d, stamp]) => { if ((sessionStorage.getItem('d21') ?? '') >= stamp) return; sessionStorage.setItem('d21', stamp); localStorage.setItem(k, JSON.stringify(d)); }, [KEY, mine, String(Date.now())]);
  await page.addInitScript(() => { window.seen = []; const t0 = Date.now(); setInterval(() => { const t = document.querySelector('.workout-sync-dialog[open], .workout-sync-reopen')?.innerText.replace(/\n+/g, ' | ').slice(0, 130) ?? '-'; if (window.seen.at(-1)?.[1] !== t) window.seen.push([Date.now(), t]); }, 50); });
  const other = async () => { await put(theirs); await finish(theirs); };
  if (!live) await other();
  await page.reload(); await page.waitForTimeout(live ? 6000 : 300); if (live) await other();
  const t0 = Date.now(); await page.unrouteAll(); if (live) await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(25000);
  const seen = await page.evaluate(() => window.seen); const left = await page.evaluate((k) => localStorage.getItem(k) !== null, KEY);
  console.log(how, live ? 'app open' : 'app opened', '| draft left:', left, '|', seen.map(([t, x]) => `${((t - t0) / 1000).toFixed(1)}s ${x}`).join(' >> '));
  await r.close();
}
await c.dispose();

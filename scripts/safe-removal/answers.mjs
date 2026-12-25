// shots.mjs <port> <out prefix: before|after> <scenarios,…> <full|core>: the question about two devices, driven in the running app.
import { createRequire } from 'node:module';
import { api, reset, go, KEY, clearDialogs } from '../rev/lib.mjs';
import { writeFileSync } from 'node:fs';
import { measure } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/wrap-measure.mjs';
const [port, state, which, mode = 'core'] = process.argv.slice(2);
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
const finish = async (draft) => { const { revision } = await (await c.get('/api/active-workout')).json(); const r = await c.post('/api/workouts', { data: { client_session_id: draft.clientSessionId, active_workout_session_id: draft.clientSessionId, active_workout_revision: revision, name: draft.name, workout_date: draft.workoutDate, category: draft.category, workout_type_id: null, notes: null, duration_minutes: 35, start_time: null, end_time: null, movements: draft.movements.map((m) => ({ exercise_id: m.exerciseId, notes: null, machine_photo_ids: [], machine_settings: [], superset_key: null, sets: m.sets.map(({ key, fromPrevious, ...s }) => s) })) } }); if (!r.ok()) throw new Error(`finish ${r.status()} ${(await r.text()).slice(0, 300)}`); return r.json(); };
const START = () => workout([move('Barbell Bench Press', set(80, 8), set(80, 8)), move('Lateral Raise', set(12.5, 12))]);
const RESUMED = async () => { const first = START(); await put(first); const w = await finish(first); return { ...START(), resumingWorkoutId: w.id, resumingWorkoutRevision: w.revision, previousDurationMinutes: 35 }; };
const refinish = async (d) => { const { revision } = await (await c.get('/api/active-workout')).json(); const r = await c.put(`/api/workouts/${d.resumingWorkoutId}`, { data: { base_revision: d.resumingWorkoutRevision, active_workout_session_id: d.clientSessionId, active_workout_revision: revision, name: d.name, workout_date: d.workoutDate, category: d.category, workout_type_id: null, notes: null, duration_minutes: 45, start_time: null, end_time: null, movements: d.movements.map((m) => ({ exercise_id: m.exerciseId, notes: null, machine_photo_ids: [], machine_settings: [], superset_key: null, sets: m.sets.map(({ key, fromPrevious, ...s }) => s) })) } }); if (!r.ok()) throw new Error(`refinish ${r.status()} ${(await r.text()).slice(0, 300)}`); if ((await (await c.get('/api/active-workout')).json()).draft) await put(null); };
const clone = (d) => structuredClone(d);
const SCENARIOS = {
  resumed: async (d) => { const mine = clone(d); mine.movements[0].sets.push(set(90, 3)); const theirs = clone(d); theirs.movements[1].sets.push(set(22, 10)); return { mine, there: () => refinish(theirs) }; },
  finished: async (d) => { const mine = clone(d); mine.movements[0].sets.push(set(82.5, 6), set(82.5, 6)); mine.movements.push(move('Triceps Pushdown', set(30, 12, { rpe: 8 }))); return { mine, there: () => finish(d) }; },
  both: async (d) => { const mine = clone(d); mine.movements[0].sets[1].reps = 7; mine.movements[0].sets.push(set(82.5, 6)); const theirs = clone(d); theirs.movements[0].sets[1].reps = 9; theirs.movements.push(move('Triceps Pushdown', set(30, 12))); mine.name = 'Chest day'; return { mine, there: async () => { await put(theirs); await finish(theirs); } }; },
  long: async (d) => { const mine = clone(d); for (const [name, kg] of [[LONG, 22.5], ['Incline Dumbbell Press', 32.5], ['Triceps Pushdown', 30], ['Cable Lateral Raise', 7.5], ['Machine Lateral Raise', 25], ['Dumbbell Bench Press', 30]]) mine.movements.push(move(name, set(kg, 12, { warmup: true, set_type: 'warmup' }), set(kg + 2.5, 10), set(kg + 2.5, 9, { rpe: 9, failed: true, notes: 'Left elbow felt a little tight, stop earlier next time' }), set(kg + 5, 8))); mine.movements.push(move('Running', { ...set(null, null), duration_seconds: 1500, distance_km: 5.2, calories_kcal: 410, average_heart_rate_bpm: 152, speed_kph: 12.5 })); mine.notes = 'Gym was busy, used the second rack.'; return { mine, there: () => finish(d) }; },
  ended: async (d) => { const mine = clone(d); mine.movements[0].sets.push(set(82.5, 6)); return { mine, there: () => put(null) }; },
  here: async (d) => { const theirs = clone(d); theirs.movements[0].sets.push(set(82.5, 6)); theirs.movements.push(move('Triceps Pushdown', set(30, 12))); return { mine: null, there: () => put(theirs) }; },
  changed: async (d) => { const mine = clone(d); mine.movements[0].sets[1].reps = 7; const theirs = clone(d); theirs.movements[0].sets[1].reps = 9; return { mine, there: () => put(theirs) }; },
};
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
const sets = (d) => d && `${d.name}: ` + d.movements.map((m) => m.sets.map((x) => `${x.weight_kg}x${x.reps}`).join(' ')).join(' | ');
const saved = async () => { const l = await (await c.get('/api/workouts?since=' + new Date().toISOString().slice(0, 10))).json(); return (Array.isArray(l) ? l : l.items ?? l.workouts).filter((w) => w.workout_date === new Date().toISOString().slice(0, 10)).map(sets); };
for (const name of which.split(',')) for (const answer of ['Keep this device', 'Use other device']) {
  await reset(+port); const start = name === 'resumed' ? await RESUMED() : START(); const browser = await chromium.launch(); const r = await go({ port: +port, browser }); const { page } = r; page.setDefaultTimeout(45000); try {
  const before = (await saved()).length; await put(start); await page.reload();
  await page.waitForFunction(([k, s]) => localStorage.getItem(k)?.includes(s), [KEY, start.clientSessionId]); await page.waitForTimeout(1500); await clearDialogs(page, 1200); await page.waitForTimeout(1500); await clearDialogs(page, 600);
  await page.route(/\/api\/active-workout/, (route) => route.abort('internetdisconnected'));
  const { mine, there } = await SCENARIOS[name](await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY)); await there();
  await page.addInitScript(([k, d, stamp]) => { if ((sessionStorage.getItem('d21') ?? '') >= stamp) return; sessionStorage.setItem('d21', stamp); if (d) localStorage.setItem(k, JSON.stringify(d)); else localStorage.removeItem(k); }, [KEY, mine, String(Date.now())]);
  await page.reload(); await page.waitForTimeout(500); await page.unrouteAll(); await page.waitForTimeout(1500); await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.locator('.workout-sync-dialog[open]').waitFor({ timeout: 90000 }); await page.waitForTimeout(1500);
  await page.evaluate((t) => [...document.querySelectorAll('.workout-sync-dialog button')].find((x) => x.textContent === t).click(), answer); await page.waitForTimeout(9000);
  const report = async (when) => { const local = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY); const server = (await (await c.get('/api/active-workout')).json()).draft; const now = await saved();
  console.log(`== ${name} / ${answer} ${when}\n  question still there: ${await page.locator('.workout-sync-dialog[open]').count() > 0}\n  here:   ${sets(local)}\n  server: ${sets(server)}\n  own session: ${local ? local.clientSessionId !== start.clientSessionId : '-'}\n  workouts today: ${before} -> ${now.length} ${JSON.stringify(now)}`); };
  console.log((await page.locator('.workout-sync-dialog[open]').count()) ? 'STILL ASKED' : ''); await report('');
  if (name === 'resumed' && answer.startsWith('Keep')) { const press = async (t) => { const ok = await page.evaluate((x) => { const b = [...document.querySelectorAll('dialog[open] button, button')].filter((y) => y.offsetParent && x.includes(y.textContent.trim())).at(-1); b?.click(); return b ? b.textContent.trim() : null; }, t); await page.waitForTimeout(3500); return ok; };
    const see = () => page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.innerText.replace(/\s+/g, ' ').slice(0, 260)).join(' || ') || [...document.querySelectorAll('button')].filter((b) => b.offsetParent).map((b) => b.textContent.trim()).filter(Boolean).join(' | ').slice(0, 300));
    await page.evaluate(() => (location.hash = '#log')); await page.waitForTimeout(2500); await clearDialogs(page, 600);
    for (const t of [['Finish', 'Finish workout'], ['Finish', 'Finish workout'], ['Keep my version']]) { console.log('  pressed', await press(t), '->', await see()); }
    await page.screenshot({ path: `${own}/resumed-end.png` }); await page.waitForTimeout(5000); await report('after finishing'); }
  } catch (e) { console.log('FAILED', name, answer, String(e).slice(0, 300)); }
  await r.close(); await browser.close().catch(() => {}); }
await c.dispose();

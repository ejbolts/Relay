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
const dlg = (p) => p.evaluate(() => document.querySelector('.workout-sync-dialog[open]')?.innerText ?? null);
const problems = []; const texts = {};
const rooms = []; const said = []; const BIG = process.env.BIG === '1';
const { chromium } = createRequire('/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs')('playwright');
for (const name of which.split(',')) {
  await reset(+port); const start = name === 'resumed' ? await RESUMED() : START(); const browser = await chromium.launch(BIG ? { args: ['--blink-settings=defaultFontSize=32'] } : {}); const r = await go({ port: +port, browser }); const { page } = r; page.setDefaultTimeout(45000); try {
  await put(start); await page.reload();
  await page.waitForFunction(([k, s]) => localStorage.getItem(k)?.includes(s), [KEY, start.clientSessionId]); await page.waitForTimeout(1500); await clearDialogs(page, 1200); await page.waitForTimeout(1500); await clearDialogs(page, 600);
  await page.route(/\/api\/active-workout/, (route) => route.abort('internetdisconnected'));
  const { mine, there } = await SCENARIOS[name](await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), KEY));
  await there();
  // The app writes its own draft as the page closes, so the changed one goes in as the next page opens.
  await page.addInitScript(([k, d, stamp]) => { if (sessionStorage.getItem('d21') === stamp || (sessionStorage.getItem('d21') ?? '') > stamp) return; sessionStorage.setItem('d21', stamp); if (d) localStorage.setItem(k, JSON.stringify(d)); else localStorage.removeItem(k); }, [KEY, mine, String(Date.now())]);
  await page.reload(); await page.waitForTimeout(500); await page.unrouteAll(); await page.waitForTimeout(1500); await page.evaluate(() => window.dispatchEvent(new Event('online')));
  try { await page.locator('.workout-sync-dialog[open]').waitFor({ timeout: 90000 }); } catch (e) { console.log(name, 'NO QUESTION', String(e).slice(0, 80)); await page.screenshot({ path: `${own}/${state}-${name}-none.png` }); continue; }
  await page.waitForTimeout(4000); texts[name] = await dlg(page); console.log(`== ${name}\n${texts[name]}\n`);
  const core = ['360x780', '390x844', '440x956']; const more = ['320x568', '344x882', '375x667', '412x915', '690x829', '1440x900'];
  for (const theme of BIG ? ['light'] : ['light', 'dark']) { await page.emulateMedia({ colorScheme: theme }); await page.waitForTimeout(300);
    for (const text of BIG ? [100] : theme === 'dark' ? [100] : [100, 200]) { await page.evaluate((t) => (document.documentElement.style.fontSize = t === 100 ? '' : `${t}%`), text);
      const widths = mode === 'full' && theme === 'light' ? [...core, ...more, ...[330, 340, 350, 370, 380, 400, 410, 420, 430].map((w) => `${w}x780`)] : core;
      for (const size of widths) { const [width, height] = size.split('x').map(Number); await page.setViewportSize({ width, height }); await page.waitForTimeout(150); if (await page.evaluate(() => { const o = [...document.querySelectorAll('dialog[open]:not(.workout-sync-dialog)')]; o.forEach((d) => [...d.querySelectorAll('button')].find((b) => b.textContent === 'Got it')?.click()); return o.length; })) await page.waitForTimeout(700);
        const m = await page.evaluate(() => { const d = document.querySelector('.workout-sync-dialog[open]') ?? (() => { throw new Error('question gone'); })(); const l = d.querySelector('.workout-sync-differences'); const b = [...d.querySelectorAll('.popup-dialog-footer button')].map((x) => { const q = x.getBoundingClientRect(); return Math.round(q.bottom) <= innerHeight && q.top >= 0; }); const q = d.getBoundingClientRect(); const h = d.querySelector(':scope > header'), f = d.querySelector('.popup-dialog-footer'); d.scrollTop = d.scrollHeight / 3; const free = Math.round(Math.min(q.bottom, f.getBoundingClientRect().top) - Math.max(q.top, h.getBoundingClientRect().bottom)); d.scrollTop = 0; return { free, box: [q.width, q.height].map(Math.round), scroll: [d.scrollHeight, d.clientHeight], side: d.scrollWidth > d.clientWidth + 1 || document.documentElement.scrollWidth > innerWidth, list: l && [l.scrollHeight, l.clientHeight], buttons: b }; });
        const found = theme === 'light' ? (await page.evaluate(`(${measure.toString()})({})`)).filter((f) => /workout-sync/.test(JSON.stringify(f))) : [];
        if (m.free < 160) console.log(`LITTLE ROOM ${name} ${theme} ${text} ${size}: ${m.free}px`); else if (width <= 440 && theme === 'light') rooms.push([m.free, `${name} ${text} ${size}`]); if (m.side || m.buttons.includes(false) || found.length) problems.push([name, theme, text, size, m, found.map((f) => `${f.check}: ${f.text?.slice(0, 60)} ${f.note ?? ''}`)]);
        if (theme === 'light' || core.includes(size)) if (core.includes(size) && text === 100 && !BIG) await page.screenshot({ path: `${media}/${name}-${theme}-${state}-${size}.png` });
        else if (['320x568', '390x844', '1440x900', '690x829'].includes(size)) await page.screenshot({ path: `${own}/${state}-${name}-${theme}-${BIG ? 'big' : text}-${size}.png` }); } } }
  } catch (e) { console.log('FAILED', name, String(e).slice(0, 300)); await page.screenshot({ path: `${own}/${state}-${name}-failed.png` }).catch(() => {}); }
  said.push(...r.problems.filter((x) => !/INTERNET_DISCONNECTED/.test(String(x)))); await r.close(); await browser.close().catch(() => {});
}
rooms.sort((a, b) => a[0] - b[0]); console.log('least room', JSON.stringify(rooms.slice(0, 4)));
for (const p of problems) console.log(JSON.stringify(p));
writeFileSync(`${own}/${state}-${which.replaceAll(',', '-')}.json`, JSON.stringify({ texts, problems }, null, 1)); console.log('console problems', said); await c.dispose();

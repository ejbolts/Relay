import { readFileSync } from 'node:fs';
import { followSplit, nextTrainingStep, upNextDone, addDays } from './app-bundle.mjs';
const step = (types) => ({ workout_type_id: types[0] ?? null, extra_workout_type_ids: types.slice(1) });
let n = 0, wrong = 0, apart = 0;
for (const seed of [1, 2, 3, 4]) for (const c of JSON.parse(readFileSync(new URL(`cases-${seed}.json`, import.meta.url)))) {
  n++; const go = (any_order_from) => followSplit({ steps: c.steps.map(step), any_order_from }, { from: c.start, step: c.step, until: c.until }, c.logged.map(([date, typeId]) => ({ date, typeId }))); const got = go(c.first); apart += got !== go(undefined);
  if ((got !== c.expected || go(undefined) !== c.without) && wrong++ < 3) console.log(JSON.stringify(c), got);
}
console.log(`histories, with and without the first day: app = server in ${n - wrong} of ${n} (${apart} end apart with it)`);
n = 0; wrong = 0; let yes = 0;
const type = (id) => ({ id, name: id, is_custom: id.startsWith('a-') });
for (const seed of [1, 2]) for (const c of JSON.parse(readFileSync(new URL(`upnext-${seed}.json`, import.meta.url)))) {
  const w = ([date, id, start, seq]) => ({ id: `${seq}`, client_session_id: `c${seq}`, workout_date: date, workout_type_id: id.startsWith('a-') ? id : null, category: id, start_time: start, created_at: `2027-03-01T10:${String(seq).padStart(2, '0')}:00Z`, is_sample: false, movements: [] });
  const plan = { name: 'S', enabled: true, start_date: c.start, progression: 'workouts', steps: c.steps.map(step), next_step: c.next, shift: c.shift, any_order_from: c.first ?? undefined };
  const rest = !c.steps[c.next].length; const [main, ...extra] = c.steps[rest ? nextTrainingStep(plan, c.next) : c.next];
  const named = { category: main, workout_type: type(main), extra_workout_types: extra.map(type), split_name: 'S', scheduled_date: rest ? addDays(c.seen, 1) : c.seen };
  const saved = c.counted.map(w), sent = c.waiting.map(w);
  const answer = upNextDone({ recommendation: named, dashboard: { recommendation: { ...named, is_rest_day: rest, scheduled_date: c.seen }, training_split: plan, history: { last_workout_date: c.counted.at(-1)?.[0] ?? null }, recent_workouts: saved }, uncounted: sent.map((workout) => ({ isNew: true, workout })), workouts: [...sent, ...saved].reverse(), today: c.today });
  n++; yes += c.done;
  if ((answer !== null) !== c.done && wrong++ < 3) console.log(JSON.stringify(c), answer);
}
console.log(`Home offline: app = server in ${n - wrong} of ${n} (${yes} done)`);

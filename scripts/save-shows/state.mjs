/** Reads the App's own `workouts` state for one session: name, date, length. */
export const appWorkout = (page, date) => page.evaluate((day) => {
  const el = document.getElementById('root') ?? document.body.firstElementChild;
  const key = Object.keys(el).find((k) => k.startsWith('__reactContainer'));
  const seen = new Set(), out = []; let raw = null; const names = (list) => list.filter((w) => w.workout_date === day).map((w) => [w.title ?? w.name, w.duration_seconds ?? w.duration_minutes, w.movements.length].join('/'));
  const walk = (f) => { while (f) { let h = f.memoizedState, i = 0; while (h && typeof h === 'object' && 'next' in h && i < 400) { const v = h.memoizedState; if (Array.isArray(v) && v.length > 5 && v[0]?.workout_date && v[0]?.movements && !seen.has(v)) { seen.add(v); raw ??= v; out.push({ n: v.length, w: v.filter((w) => w.workout_date === day).map((w) => [w.title ?? w.name, w.duration_seconds ?? w.duration_minutes, w.movements.length].join('/')) }); } if (Array.isArray(v) && v.length === 2 && Array.isArray(v[0]) && Array.isArray(v[1]) && raw && v[1].length === 2 && v[1][1] === raw) { out[0] = { n: v[0].length, w: names(v[0]) }; } h = h.next; i++; } walk(f.child); f = f.sibling; } };
  walk(el[key].stateNode.current); return out;
}, date);
/** Whether App's exercise list and its workouts still name an exercise. */
export const appNames = (page, name) => page.evaluate((wanted) => {
  const el = document.getElementById('root') ?? document.body.firstElementChild;
  const key = Object.keys(el).find((k) => k.startsWith('__reactContainer'));
  const out = { exercises: null, workouts: null };
  const walk = (f) => { while (f) { let h = f.memoizedState, i = 0; while (h && typeof h === 'object' && 'next' in h && i < 400) { const v = h.memoizedState;
    if (v && !Array.isArray(v) && Array.isArray(v.exercises) && 'loaded' in v && out.exercises === null) out.exercises = v.exercises.some((e) => e.name === wanted);
    if (Array.isArray(v) && v.length > 5 && v[0]?.workout_date && v[0]?.movements && out.workouts === null) out.workouts = v.some((w) => w.movements.some((m) => m.exercise.name === wanted));
    h = h.next; i++; } walk(f.child); f = f.sibling; } };
  walk(el[key].stateNode.current); return out;
}, name);

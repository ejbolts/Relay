/** Reads the App's own `workouts` state for one session: name, date, length. */
export const appWorkout = (page, date) => page.evaluate((day) => {
  const el = document.getElementById('root') ?? document.body.firstElementChild;
  const key = Object.keys(el).find((k) => k.startsWith('__reactContainer'));
  const seen = new Set(), out = [];
  const walk = (f) => { while (f) { let h = f.memoizedState, i = 0; while (h && typeof h === 'object' && 'next' in h && i < 400) { const v = h.memoizedState; if (Array.isArray(v) && v.length > 5 && v[0]?.workout_date && v[0]?.movements && !seen.has(v)) { seen.add(v); out.push({ n: v.length, w: v.filter((w) => w.workout_date === day).map((w) => [w.title ?? w.name, w.duration_seconds ?? w.duration_minutes, w.movements.length].join('/')) }); } h = h.next; i++; } walk(f.child); f = f.sibling; } };
  walk(el[key].stateNode.current); return out;
}, date);

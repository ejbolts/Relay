import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const [, , side, port] = process.argv; const { context, base, close } = await open({ port: Number(port), account: 'sample-heavy', device: '390x844' });
const get = async (p) => (await context.request.get(base + p, { timeout: 150000 })).json(); const S = (weight_kg, reps, set_type = 'normal') => ({ weight_kg, reps, set_type, warmup: set_type === 'warmup', rest_seconds: 120, completed: true });
const plan = (await get('/api/dashboard')).recommendation.routine_day.movements; const [w] = await get('/api/workouts?limit=1');
const movements = plan.map((m) => ({ exercise_id: m.exercise_id, notes: null, machine_photo_ids: [], machine_settings: [], superset_key: null, sets: [S(40, 8, 'warmup'), S(60, 8), S(60, 8), S(60, 8)] }));
const r = await context.request.put(`${base}/api/workouts/${w.id}`, { timeout: 150000, headers: { origin: base }, data: { name: w.name, workout_date: w.workout_date, category: w.category, workout_type_id: w.workout_type_id, notes: w.notes, duration_minutes: w.duration_minutes, start_time: w.start_time, end_time: w.end_time, movements } });
console.log(side, r.status(), w.workout_date, plan.length, 'exercises'); await close();

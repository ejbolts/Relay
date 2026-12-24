import { open } from '/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/relay.mjs';
const { context, base, close } = await open({ port: Number(process.argv[2]), account: 'sample-heavy', device: '390x844' }); const get = async (p) => (await context.request.get(base + p, { timeout: 150000 })).json();
const plan = (await get('/api/dashboard')).recommendation.routine_day.movements; const all = await get('/api/workouts?limit=25');
const show = (s) => `${s.weight_kg}x${s.reps}${s.set_type === 'warmup' || s.warmup ? 'w' : ''}${s.failed ? 'f' : ''}`;
for (const m of plan) { const w = all.find((w) => w.movements.some((x) => x.exercise.id === m.exercise_id)); const x = w?.movements.find((x) => x.exercise.id === m.exercise_id);
  console.log(m.exercise.name, '| plan', m.sets.map((s) => `${s.weight_kg ?? '_'}x${s.reps ?? '_'}${s.set_type === 'warmup' ? 'w' : ''}`).join(' '), m.rep_range ? `range ${m.rep_range.min}-${m.rep_range.max}` : 'no range', '| last', w?.workout_date, x?.sets.map(show).join(' '), '| best e1RM before', x ? Math.max(...all.filter((o) => o.id !== w.id).flatMap((o) => o.movements.filter((y) => y.exercise.id === m.exercise_id).flatMap((y) => y.sets.map((s) => (s.weight_kg ?? 0) * (1 + (s.reps ?? 0) / 30))))).toFixed(1) : '-'); }
await close();

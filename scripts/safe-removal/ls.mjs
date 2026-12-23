import { go } from './lib.mjs';
for (const port of [8277, 8278]) { const r = await go({ port }); const w = await (await r.context.request.get(`${r.base}/api/workouts?limit=6`)).json(); console.log(port, w.map((x) => [x.id, x.name, x.workout_date, x.created_at, x.movements.length].join(' '))); await r.close(); }

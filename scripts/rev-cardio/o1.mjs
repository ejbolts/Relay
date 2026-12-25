// claim: page heights and the #733 rows; claims about a list of steps on a run; time field of a set row for a saved draft from the older release
import { guard, open, api, exercises, make, set, edit, OUT } from './lib.mjs';
for (const port of [8402, 8401]) {
  const s = await open({ port, account: 'sample-regular', device: '390x844' }); const p = s.page; await guard(s);
  const ex = await exercises(s); const E = (n) => ex.find(e => e.name === n); const f = { duration_seconds: 1770, distance_km: 5.25, calories_kcal: 320, average_heart_rate_bpm: 151, speed_kph: 10.7 };
  const mk = async (n, m) => (await make(s, { name: n + Date.now(), duration_minutes: 95, movements: m })).name;
  for (const [n, m] of [['HOne ', [{ exercise_id: E('Running').id, sets: [set(f)] }]], ['HTwo ', [{ exercise_id: E('Running').id, sets: [set(f)] }, { exercise_id: E('Rowing').id, sets: [set(f)] }]], ['HThree ', [{ exercise_id: E('Running').id, sets: [set(f), set(f), set(f)] }]]]) { await edit(s, await mk(n, m)); console.log(port, n, await p.evaluate(() => document.documentElement.scrollHeight)); }
  await s.close();
}

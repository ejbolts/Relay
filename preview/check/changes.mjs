// Makes one of every kind of change on the stand-in and writes them down as a log, so that
// capture/replay.py can make them on the real server and compare.mjs can compare the two.
//   node changes.mjs <account> <log.json>
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { open } from './standin.mjs';

const [key, file] = process.argv.slice(2);
const preview = open(key);
const account = await preview.signIn();
const log = [];
async function act(m, p, b = null) {
  account.made = [];
  const answer = await preview.ask(m, p, b);
  const id = answer.body?.id;
  log.push({ m, p, b, i: id ? [id] : [] });
  if (answer.status >= 400) console.log(`${answer.status} ${m} ${p} ${answer.body?.error?.message}`);
  // As the app does. What an award's day is depends on the workouts there when it is first read.
  if (m !== 'GET' && /^\/api\/(workouts|cardio|body-measurements|exercises)/.test(p)) await act('GET', '/api/profile/unlocks');
  return answer.body;
}

const ask = async (path) => (await preview.ask('GET', path)).body;

const exercises = await ask('/api/exercises');
const named = (name) => exercises.find((item) => item.name === name);
const set = (weight_kg, reps, more = {}) => ({
  reps, weight_kg, rpe: 8, rest_seconds: 120, duration_seconds: null, distance_km: null, set_type: 'normal', notes: null, completed: true, ...more,
});
const movement = (name, sets, more = {}) => ({ exercise_id: named(name).id, notes: null, machine_photo_ids: [], machine_settings: [], superset_key: null, sets, ...more });
const workout = (name, date, movements, more = {}) => ({
  client_session_id: randomUUID(), name, workout_date: date, category: 'push', workout_type_id: 'push', notes: null, duration_minutes: null,
  start_time: '09:00', end_time: '10:05', movements, ...more,
});
const day = '2026-12-23';

// Training. No account did these lifts on these days: the server lists two sessions of one day by
// their random ids, so there would be nothing to compare.
const push = await act('POST', '/api/workouts', workout('Push', day, [
  movement('Barbell Bench Press', [set(40, 10, { set_type: 'warmup', warmup: true }), set(150, 5), set(120, 8, { rpe: null })]),
  movement('Overhead Press', [set(60, 6)], { superset_key: 'a' }),
  movement('Pull-up', [set(null, 9), set(10, 5)], { superset_key: 'a' }),
], { notes: '  Felt good  ' }));
await act('POST', '/api/workouts', workout('Mixed', '2026-12-19', [
  movement('Deadlift', [set(180, 3)]),
  movement('Running', [set(null, null, { duration_seconds: 1500, distance_km: 5.2, average_heart_rate_bpm: 151, rpe: null })]),
], { category: 'full_body', workout_type_id: null }));
const gone = await act('POST', '/api/workouts', workout('Gone', '2026-12-17', [movement('Back Squat', [set(200, 5)])]));
await act('PUT', `/api/workouts/${push.id}`, {
  ...workout('Push, edited', day, [movement('Barbell Bench Press', [set(152.5, 5), set(120, 8)]), movement('Lateral Raise', [set(12, 15), set(12, 14)])]),
  base_revision: push.revision,
});
await act('DELETE', `/api/workouts/${gone.id}`);
const old = (await ask('/api/workouts/snapshot')).workouts.filter((row) => row.id !== push.id)[2];
if (old) await act('DELETE', `/api/workouts/${old.id}`);

// A change that takes awards away asks first, a save of the same is not asked about twice
const kept = (await ask('/api/workouts/snapshot')).workouts;
const input = ({ name, workout_date, category, workout_type_id, notes, duration_minutes, start_time, end_time, movements, revision }) => ({
  name, workout_date, category, workout_type_id, notes, duration_minutes, start_time, end_time, base_revision: revision,
  movements: movements.map((item) => ({ exercise_id: item.exercise.id, notes: item.notes, machine_photo_ids: item.machine_photos.map((photo) => photo.id), machine_settings: item.machine_settings, superset_key: item.superset_group_id, sets: item.sets })),
});
const heavy = kept.map((row) => ({ row, kg: Math.max(0, ...row.movements.flatMap((item) => (item.exercise.name === 'Barbell Bench Press' ? item.sets.map((one) => one.weight_kg ?? 0) : []))) })).sort((a, b) => b.kg - a.kg)[0].row;
const light = { ...input(heavy), movements: input(heavy).movements.map((item) => ({ ...item, sets: item.sets.map((one) => ({ ...one, weight_kg: one.weight_kg && 5 })) })) };
await act('PUT', `/api/workouts/${heavy.id}?check_awards=true`, light);
await act('PUT', `/api/workouts/${heavy.id}?check_awards=true`, { ...input(heavy), notes: 'Only a note' });
await act('PUT', `/api/workouts/${heavy.id}?check_awards=true`, { ...light, base_revision: heavy.revision });
await act('PUT', `/api/workouts/${heavy.id}`, { ...light, base_revision: heavy.revision + 1 });

// The live workout: numbered saves, one whose answer was lost, and finishing
const device = randomUUID(), live = randomUUID(), start = Date.parse('2026-12-23T15:50:00Z');
const draft = (count, more = {}) => ({
  version: 1, clientSessionId: live, startedAt: start, updatedAt: start + count * 60000, lastActiveAt: start + count * 60000, name: 'Live', workoutDate: day, category: 'push', workoutTypeId: 'push', notes: '',
  movements: [{ key: 'a', exerciseId: named('Overhead Press').id, notes: '', machinePhotoIds: [], supersetKey: null, sets: Array.from({ length: count }, (_, index) => ({ key: `s${index}`, ...set(50, 8) })) }], ...more,
});
const before = await ask('/api/active-workout');
if (!before.draft) {
  const at = before.revision;
  const numbered = (number) => ({ device, number });
  await act('PUT', '/api/active-workout', { revision: at, base: null, draft: draft(1), save: numbered(1) });
  await act('PUT', '/api/active-workout', { revision: at, base: null, draft: draft(1), save: numbered(1) });
  await act('PUT', '/api/active-workout', { revision: at + 1, base: draft(1), draft: draft(2), save: numbered(2) });
  await act('PUT', '/api/active-workout', { revision: at + 1, base: draft(1), draft: draft(3), save: numbered(3), unanswered: { saves: [{ ...numbered(2), draft: draft(2) }] } });
  await act('PUT', '/api/active-workout', { revision: at + 1, base: draft(1), draft: draft(4), save: numbered(4) });
  const done = workout('Live', day, [movement('Overhead Press', [set(50, 8), set(50, 8), set(50, 8)])], { client_session_id: live, start_time: '15:50', end_time: '16:40' });
  await act('POST', '/api/workouts', { ...done, active_workout_unanswered: true });
  await act('POST', '/api/workouts', { ...done, active_workout_revision: at + 1 });
  await act('POST', '/api/workouts', { ...done, active_workout_revision: at + 3 });
  await act('POST', '/api/workouts', { ...done, active_workout_revision: at + 3 });
  await act('POST', '/api/workouts', { ...done, name: 'Another', active_workout_revision: at + 3 });
  await act('PUT', '/api/active-workout', { revision: at + 4, base: null, draft: draft(5), save: numbered(5) });
}

// Cardio saved through the workout queue, with what no set has a place for
const run = (minutes, metrics, more = {}) => workout('Running cardio', '2026-12-21', [{ ...movement('Running', [set(null, null, { duration_seconds: minutes * 60, distance_km: 6.1, average_heart_rate_bpm: 141, calories_kcal: 400, rpe: null })]), notes: 'Along the river', ...(metrics && { cardio_metrics: metrics }) }], { category: 'cardio', workout_type_id: null, start_time: null, end_time: null, duration_minutes: minutes, ...more });
const queued = await act('POST', '/api/workouts', run(35, { average_power_watts: 210, average_mets: 9.5, elevation_gain_m: 64 }));
await act('PUT', `/api/workouts/${queued.id}`, { ...run(36, null, { client_session_id: null }), base_revision: queued.revision });

// Sessions go along with their exercise: two runs change places, one is corrected, one goes, another replaces it
const leg = (minutes, km, metrics, notes = null) => ({ ...movement('Running', [set(null, null, { duration_seconds: minutes * 60, distance_km: km, rpe: null })]), notes, ...(metrics && { cardio_metrics: metrics }) });
const presses = movement('Overhead Press', [set(40, 10)]);
const both = (movements, more = {}) => workout('Runs around it', '2026-12-10', movements, { start_time: null, end_time: null, duration_minutes: 80, ...more });
const around = await act('POST', '/api/workouts', both([leg(30, 6, { average_power_watts: 200, average_mets: 9, elevation_gain_m: 40 }, 'Out'), presses, leg(20, 3.5, { average_power_watts: 180, average_mets: 8, elevation_gain_m: 12 }, 'Back')], { client_session_id: randomUUID() }));
await act('PUT', `/api/workouts/${around.id}`, both([leg(20, 3.5, null, 'Back'), leg(30, 6, null, 'Out'), presses], { base_revision: around.revision }));
await act('PUT', `/api/workouts/${around.id}`, both([presses, leg(20, 3.5, null, 'Back'), leg(31, 6.2, null, 'Out')], { base_revision: around.revision + 1 }));
await act('PUT', `/api/workouts/${around.id}`, both([leg(31, 6.2, null, 'Out'), presses], { base_revision: around.revision + 2 }));
await act('PUT', `/api/workouts/${around.id}`, both([{ ...leg(31, 6.2, null, 'Out'), exercise_id: named('Cycling').id }, presses, leg(10, 2)], { base_revision: around.revision + 3 }));

// Cardio
const cardio = (activity_type, date, minutes, more = {}) => ({
  session_date: date, exercise_id: named(activity_type)?.id ?? null, activity_type, duration_minutes: minutes, calories_kcal: null, average_heart_rate_bpm: null,
  distance_km: null, intensity: null, zone: null, qualifies_zone2: false, notes: null, ...more,
});
await act('POST', '/api/cardio', cardio('Running', day, 52, { distance_km: 10.4, average_heart_rate_bpm: 148 }));
const ride = await act('POST', '/api/cardio', cardio('Cycling', '2026-12-22', 45, { average_heart_rate_bpm: 128, zone: 'Zone 2', qualifies_zone2: true, calories_kcal: 380 }));
await act('PUT', `/api/cardio/${ride.id}`, cardio('Cycling', '2026-12-22', 50, { average_heart_rate_bpm: 129, zone: 'Zone 2', qualifies_zone2: true }));
const spare = await act('POST', '/api/cardio', cardio('Walking', '2026-12-18', 30));
await act('DELETE', `/api/cardio/${spare.id}`);
await act('PUT', '/api/cardio-preferences', {
  heart_rate_zones: [[1, 100, 119], [2, 120, 139], [3, 140, 155], [4, 156, 172], [5, 173, 195]].map(([zone, min_bpm, max_bpm]) => ({ zone, min_bpm, max_bpm })),
  goals: [{ zone: 2, minutes: 120 }, { zone: 4, minutes: 20 }],
});

// Body
await act('POST', '/api/body-measurements', { measurement_date: day, weight_kg: 80.2, body_fat_pct: 17.5, notes: null });
const weighed = await act('POST', '/api/body-measurements', { measurement_date: '2026-12-17', weight_kg: 81, body_fat_pct: null, notes: 'Evening' });
await act('POST', '/api/body-measurements', { measurement_date: '2026-12-17', weight_kg: 81.1, body_fat_pct: null, notes: null });
await act('DELETE', `/api/body-measurements/${weighed.id}`);
await act('PUT', '/api/body-sizes', { measurement_date: day, neck_cm: 38, shoulders_cm: null, chest_cm: 101, waist_cm: 84, hips_cm: 97, left_arm_cm: 36, right_arm_cm: 36.2, left_thigh_cm: null, right_thigh_cm: null, left_calf_cm: null, right_calf_cm: null, wrist_cm: null, ankle_cm: null });
const goal = await act('POST', '/api/body-weight-goals', { start_date: day, target_date: '2027-03-01', start_weight_kg: 80.2, target_weight_kg: 78, active: true });
await act('PUT', `/api/body-weight-goals/${goal.id}`, { start_date: day, target_date: '2027-03-15', start_weight_kg: 80.2, target_weight_kg: 77, maintenance_min_kg: null, maintenance_max_kg: null, active: true });

// Exercises
const row = named('Barbell Row');
const custom = await act('POST', '/api/exercises', { name: 'Landmine Row', category: 'pull', kind: 'strength', muscle_group: row.muscle_group, equipment: row.equipment, muscle_set_credits: row.muscle_contributions.map((item) => ({ muscle_name: item.muscle_name, sets: item.contribution_factor })) });
await act('PATCH', `/api/exercises/${custom.id}`, { name: 'Landmine Row, wide' });
await act('PATCH', `/api/exercises/${named('Deadlift').id}/favorite`, { is_favorite: true });
await act('PATCH', `/api/exercises/${named('Barbell Bench Press').id}/partial-sets`, { partial_sets_enabled: false, week_start: '2026-12-21' });
await act('PUT', `/api/exercises/${named('Leg Press').id}/machine-settings`, { settings: [{ name: 'Seat', value: '4' }] });
await act('POST', '/api/workouts', workout('Pull', '2026-12-16', [{ ...movement('Barbell Row', [set(80, 8)]), exercise_id: custom.id }], { category: 'pull', workout_type_id: 'pull' }));
await act('POST', `/api/exercises/${custom.id}/merge`, { target_exercise_id: named('Barbell Row').id });

const press = named('Overhead Press');
const twin = await act('POST', '/api/exercises', { name: 'Strict Press at Home', category: 'push', kind: 'strength', muscle_group: press.muscle_group, equipment: press.equipment, muscle_set_credits: press.muscle_contributions.map((item) => ({ muscle_name: item.muscle_name, sets: item.contribution_factor })) });
await act('POST', '/api/workouts', workout('Both', '2026-12-13', [movement('Overhead Press', [set(40, 10)], { notes: 'First' }), { ...movement('Overhead Press', [set(42.5, 8)], { notes: 'Then' }), exercise_id: twin.id }]));
await act('POST', `/api/exercises/${twin.id}/merge`, { target_exercise_id: press.id });

// Settings
await act('PUT', '/api/training-preferences', { preferred_weight_unit: 'kg', week_start: 'monday', zone2_goal_minutes: 120, weekly_muscle_set_goal: 12, weekly_muscle_set_goals: { Biceps: 8 }, default_rest_seconds: 90, extra_reps_enabled: false });
const layout = await ask('/api/home-layout');
await act('PUT', '/api/home-layout', { ...layout, hidden: layout.hidden.slice(1), order: [...layout.order].reverse() });
await act('PUT', '/api/workout-auto-save', { after_minutes: 60 });
await act('PUT', '/api/app-notices', { weekly_review_seen: '2026-12-21' });
const type = await act('POST', '/api/workout-types', { name: 'Arms', color: '#7c3aed' });
await act('PATCH', `/api/workout-types/${type.id}`, { name: 'Arms and abs' });
const colours = await ask('/api/workout-type-colors');
await act('PUT', '/api/workout-type-colors', { ...colours, push: '#0ea5e9' });

// Blocks, splits
await act('POST', '/api/training-blocks', { name: 'Winter', start_date: '2026-12-14', planned_end_date: '2027-02-01', deload: false, color: null });
const blocks = (await ask('/api/training-blocks')).blocks;
await act('PUT', `/api/training-blocks/${blocks.at(-1).id}`, { name: 'Winter build', start_date: '2026-12-15', planned_end_date: null, deload: true, color: '#0ea5e9' });
const planned = (name, reps) => ({ exercise_id: named(name).id, rep_range: { min: 6, max: 10 }, sets: [1, 2, 3].map(() => ({ reps, weight_kg: null, duration_seconds: null, distance_km: null, rest_seconds: 120, set_type: 'normal' })) });
const routine = await act('POST', '/api/routines', {
  name: 'Two days', shared: true,
  days: [
    { workout_type_id: 'push', extra_workout_type_ids: [], movements: [planned('Barbell Bench Press', 8)] },
    { workout_type_id: null, extra_workout_type_ids: [], movements: [] },
    { workout_type_id: type.id, extra_workout_type_ids: ['pull'], movements: [planned('Barbell Row', 8)] },
  ],
});
await act('POST', `/api/routines/${routine.id}/use?on_date=${day}`, { start_date: day, progression: 'workouts' });
await act('PUT', `/api/training-split/position?on_date=${day}`, { step: 2, rest_saved: false });

// Profile and awards
const borders = (await ask('/api/profile/borders')).borders.filter((item) => item.unlocked);
if (borders[0]) await act('PUT', '/api/profile/border', { border: borders[0].key });
const badges = (await ask('/api/profile/badges')).badges.filter((item) => item.unlocked);
if (badges[0]) await act('PUT', '/api/profile/badges/pins', { badges: badges.slice(0, 2).map((item) => item.key) });
await act('POST', '/api/profile/badges/long-way-up/run');
await act('PATCH', '/api/profile', { display_name: 'Someone  Else' });

// Other members
const friends = (await ask('/api/sharing/friends')).friends;
const feed = (await ask('/api/sharing/feed')).items.filter((item) => item.workout && item.profile?.id !== account.id);
for (const [index, item] of feed.slice(0, 3).entries()) await act('PUT', `/api/sharing/workouts/${item.workout.id}/reaction`, { reaction: ['fire', 'strong', 'clap'][index] });
if (feed[0]) {
  await act('DELETE', `/api/sharing/workouts/${feed[0].workout.id}/reaction`);
  const said = await act('POST', `/api/sharing/workouts/${feed[0].workout.id}/comments`, { body: 'Nice work', parent_id: null });
  if (said?.id) await act('PATCH', `/api/sharing/comments/${said.id}`, { body: 'Nice work!' });
}
const waiting = (await ask('/api/sharing/notifications')).requests ?? [];
if (waiting[0]) await act('POST', `/api/sharing/friends/${waiting[0].id}/accept`);
const other = (await ask('/api/sharing/suggestions')).profiles[0];
if (other) await act('POST', `/api/sharing/friends/${other.id}`);
if (friends[1]) await act('DELETE', `/api/sharing/friends/${friends[1].profile?.id ?? friends[1].id}`);
const choices = await ask('/api/sharing');
await act('PUT', '/api/sharing', { ...choices, share_body_weight: true, share_notes: true, pending_requests: undefined });
await act('PUT', '/api/sharing/lifts', { exercise_ids: [named('Back Squat').id, named('Deadlift').id] });

// The two-step sign-up
const invite_code = 'RELAY-SAMPLE';
await act('POST', '/api/auth/signup-check', { invite_code: 'wrong' });
await act('POST', '/api/auth/signup-check', { invite_code });
await act('POST', '/api/auth/signup-check', { invite_code, display_name: 'Someone New', username: 'sample-regular' });
await act('POST', '/api/auth/signup-check', { invite_code, display_name: 'someone  else', username: 'New.Person' });
await act('POST', '/api/auth/register', { invite_code, display_name: 'Someone New', username: 'sample-heavy', password: 'long-enough-1' });

writeFileSync(file, JSON.stringify(log));
console.log(`${log.length} changes`);

/** Everything a member saves about their own training, with the server's checks (tracker.py). */
import { mergeTipStates } from '../../frontend/src/tipSync';
import { type Account, numberWorkout } from './account';
import { cardioSessions, clearEmptiedCardio, moveCardio, syncWorkoutCardio } from './cardio';
import { muscleCredits } from './dashboard';
import { placesAfter } from './entries';
import { addDays, byText, clone, groupBy, Refusal, round, type Row, startOfWeek, sum } from './lib';
import { endedBefore, finishLive } from './live';
import { moveSplit, readRoutineDay, splitRead } from './split';

const invalid = (message: string) =>
  new Refusal(422, message, 'validation_error', { details: [{ loc: ['body'], msg: message, type: 'value_error' }] });
const refuse = (status: number, message: string, code?: string) => new Refusal(status, message, code);
const text = (value: unknown): string | null => (typeof value === 'string' ? value.trim() || null : null);

function find(rows: Row[], id: string, name: string): Row {
  const row = rows.find((item) => item.id === id);
  if (!row) throw refuse(404, `${name} was not found.`);
  return row;
}

const drop = (rows: Row[], row: Row) => void rows.splice(rows.indexOf(row), 1);
/** The payload's own fields that the saved row has, so nothing unknown is stored. */
const known = (shape: Row, body: Row) =>
  Object.fromEntries(Object.entries(body).filter(([key, value]) => key in shape && value !== undefined));

// Workouts

const CHANGED_ELSEWHERE = 'This workout was changed on another device after you opened it here.';

/** Ends a superset with fewer than two exercises left in it. */
function endLoneSupersets(movements: Row[]) {
  const groups = groupBy(movements, (movement) => movement.superset_group_id as string | null);
  for (const movement of movements)
    if (movement.superset_group_id && groups.get(movement.superset_group_id)!.length < 2)
      Object.assign(movement, { superset_group_id: null, superset_name: null });
}

/** Two entries of one strength exercise as one, or null when it can't hold all of both. */
function together(first: Row, second: Row): Row | null {
  const photos = [...first.machine_photos, ...second.machine_photos.filter((photo: Row) => !first.machine_photos.some((one: Row) => one.id === photo.id))];
  const settings = new Map<string, Row>(first.machine_settings.map((item: Row) => [item.name, item]));
  for (const item of second.machine_settings) {
    if (settings.has(item.name) && settings.get(item.name)!.value !== item.value) return null;
    settings.set(item.name, item);
  }
  const sets = [...first.sets, ...second.sets];
  const notes = [...new Set([first.notes, second.notes].filter(Boolean))].join('\n') || null;
  const [group, other] = [first.superset_group_id, second.superset_group_id];
  if (
    (photos.length && sets.some((set) => !set.machine_photo_id)) ||
    (other && group && other !== group) ||
    sets.length > 100 ||
    (notes?.length ?? 0) > 2000 ||
    photos.length > 20 ||
    settings.size > 20
  )
    return null;
  return {
    ...first,
    sets,
    notes,
    machine_photos: photos,
    machine_settings: [...settings.values()],
    superset_group_id: group ?? other,
    superset_name: group ? first.superset_name : second.superset_name,
  };
}

/** Gives a workout one entry of each strength exercise, if it can be: repeated_exercises.py. */
function exercisesOnce(account: Account, movements: Row[]): Row[] {
  const kept: Row[] = [];
  const places = new Map<string, number>();
  for (const movement of movements) {
    const place = places.get(movement.exercise_id);
    const cardio = account.exercise(movement.exercise_id).kind === 'cardio';
    const both = place === undefined || cardio ? null : together(kept[place], movement);
    if (both) kept[place!] = both;
    else places.set(movement.exercise_id, kept.push(movement) - 1);
  }
  if (kept.length < movements.length) endLoneSupersets(kept);
  return kept;
}

function writeWorkout(account: Account, workout: Row, body: Row) {
  const name = text(body.name);
  if (!name) throw invalid('Enter a workout name.');
  if (!body.movements?.length) throw invalid('Add at least one exercise.');
  if (!body.movements.some((movement: Row) => movement.sets.some((set: Row) => set.completed !== false)))
    throw invalid('A workout must contain at least one completed set.');
  let duration = body.duration_minutes ?? null;
  if (body.start_time && body.end_time) {
    const seconds = (time: string) =>
      time.split(':').reduce((total, part, index) => total + Number(part) * [3600, 60, 1][index], 0);
    duration = Math.round(((((seconds(body.end_time) - seconds(body.start_time)) % 86400) + 86400) % 86400) / 60);
  }
  const custom = account.db.workout_types.some((item) => item.id === body.workout_type_id && item.is_custom);
  const full = (time: string | null | undefined) => (time ? (time.length === 5 ? `${time}:00` : time) : null);
  const { shapes } = account;
  Object.assign(workout, {
    name,
    workout_date: body.workout_date,
    category: body.category,
    workout_type_id: custom ? body.workout_type_id : null,
    notes: text(body.notes),
    duration_minutes: duration,
    start_time: full(body.start_time),
    end_time: full(body.end_time),
    updated_at: account.timestamp(),
    movements: body.movements.map((movement: Row) => {
      const exercise = account.db.exercises.find((item) => item.id === account.exercise(movement.exercise_id).id);
      if (!exercise) throw refuse(422, `Exercise ${movement.exercise_id} was not found.`);
      const photos = (movement.machine_photo_ids ?? []).map((id: string) => {
        const photo = account.db.machine_photos.find(
          (item) => item.id === id || (item.merged_from_ids ?? []).includes(id),
        );
        if (!photo) throw refuse(422, 'A pinned machine photo was not found.');
        return machineRead(photo);
      });
      return {
        ...clone(shapes.movement),
        exercise_id: exercise.id,
        notes: text(movement.notes),
        machine_settings: movement.machine_settings ?? [],
        machine_photos: photos,
        superset_group_id: movement.superset_key ?? null,
        sets: movement.sets.map((set: Row) => {
          const type = set.warmup ? 'warmup' : (set.set_type ?? 'normal');
          return {
            ...clone(shapes.set),
            completed: true,
            ...known(shapes.set, set),
            set_type: type,
            warmup: type === 'warmup',
            notes: text(set.notes),
            machine_photo_id:
              set.machine_photo_id === undefined && photos.length === 1 ? photos[0].id : (set.machine_photo_id ?? null),
          };
        }),
      };
    }),
  });
  endLoneSupersets(workout.movements);
  workout.movements = exercisesOnce(account, workout.movements);
  const keys = [...new Set(workout.movements.map((movement: Row) => movement.superset_group_id).filter(Boolean))];
  for (const movement of workout.movements) {
    const group = keys.indexOf(movement.superset_group_id);
    if (group < 0) continue;
    movement.superset_group_id = `${workout.id.slice(0, 24)}ffff${String(group).padStart(8, '0')}`;
    movement.superset_name = `Superset ${group + 1}`;
  }
  numberWorkout(workout);
}

/** What a workout holds, as text: the same for a stored one and a save that would change nothing. */
function content(workout: Row): string {
  const { name, workout_date, category, workout_type_id, notes, duration_minutes, start_time, end_time } = workout;
  const movements = workout.movements.map((movement: Row) => ({
    exercise: movement.exercise_id,
    notes: movement.notes,
    superset: movement.superset_name,
    photos: movement.machine_photos.map((photo: Row) => photo.id).sort(),
    settings: movement.machine_settings,
    sets: movement.sets.map((set: Row) => Object.entries(set).filter(([key]) => key !== 'id').sort((a, b) => byText(a[0], b[0]))),
  }));
  return JSON.stringify([name, workout_date, category, workout_type_id, notes, duration_minutes, start_time, end_time, movements]);
}

/** The metrics of sessions sent by the cardio form, by the exercise's place in the workout. */
const loggedCardio = (body: Row): Map<number, Row> =>
  new Map(body.movements.flatMap((movement: Row, index: number) => (movement.cardio_metrics ? [[index, movement.cardio_metrics]] : [])));

function createWorkout(account: Account, body: Row): Row {
  const session = body.client_session_id ?? null;
  const existing = session && account.db.workouts.find((row) => row.client_session_id === session);
  if (existing) {
    const again = clone(existing);
    writeWorkout(account, again, body);
    finishLive(account, body, session, content(again), content(existing));
    return existing;
  }
  const workout: Row = {
    ...clone(account.shapes.workout),
    id: account.newId(),
    client_session_id: session,
    created_at: account.timestamp(),
    revision: 1,
    is_sample: false,
    photos: [],
    trained_with: [],
    trained_with_count: 0,
  };
  writeWorkout(account, workout, body);
  finishLive(account, body, session, '', null);
  account.db.workouts.push(workout);
  syncWorkoutCardio(account, workout, loggedCardio(body));
  return workout;
}

/** What this save says about sets. */
function sentFields(account: Account, body: Row): string[] {
  const names = new Set<string>(body.movements.flatMap((movement: Row) => movement.sets.flatMap(Object.keys)));
  return [...names].filter((name) => name in account.shapes.set && name !== 'id' && name !== 'order_index').sort();
}

export function updateWorkout(account: Account, id: string, body: Row): Row {
  const workout = find(account.db.workouts, id, 'Workout');
  const session = body.active_workout_session_id ?? null;
  const next = clone(workout);
  writeWorkout(account, next, body);
  const saved = endedBefore(account, body) ? content(workout) : null;
  if (saved !== null && finishLive(account, body, session, content(next), saved)) return workout;
  if (body.base_revision != null && body.base_revision !== workout.revision) {
    const live = account.db.active_workout.draft?.clientSessionId === session;
    // Refused only when it isn't this same save again, its first answer lost.
    if (!(live && session) && content(next) === content(workout)) return workout;
    throw refuse(409, CHANGED_ELSEWHERE, 'workout_conflict');
  }
  finishLive(account, body, session, '', null);
  clearEmptiedCardio(account, workout, body);
  moveCardio(account, workout, placesAfter(workout.movements, next.movements, sentFields(account, body)));
  Object.assign(workout, next, { revision: workout.revision + 1 });
  syncWorkoutCardio(account, workout, loggedCardio(body));
  return workout;
}

export function removeWorkout(account: Account, id: string) {
  const { db } = account;
  drop(db.workouts, find(db.workouts, id, 'Workout'));
  db.cardio = db.cardio.filter((row) => row.source_workout_id !== id);
}

// Machines

const machineRead = (photo: Row): Row => {
  const { workout_count: _, last_used_date: __, exercise_name: ___, ...read } = photo;
  return read;
};

export function machineUsage(account: Account, exerciseId: string | null): Row[] {
  const used = account.memo('machine-use', () => {
    const counts = new Map<string, { workout_count: number; last_used_date: string }>();
    for (const workout of account.newestFirst())
      for (const id of new Set<string>(
        workout.movements.flatMap((movement: Row) => movement.machine_photos.map((photo: Row) => photo.id)),
      )) {
        const item = counts.get(id);
        if (item) item.workout_count += 1;
        else counts.set(id, { workout_count: 1, last_used_date: workout.workout_date });
      }
    return counts;
  });
  return account.db.machine_photos
    .filter((photo) => !exerciseId || photo.exercise_id === exerciseId)
    .map((photo) => ({ ...photo, ...(used.get(photo.id) ?? { workout_count: 0, last_used_date: null }) }) as Row)
    .sort((a, b) =>
      exerciseId ? byText(b.created_at, a.created_at) : byText(b.last_used_date ?? '', a.last_used_date ?? ''),
    );
}

function readMapping(account: Account, exerciseId: string): Row {
  find(account.db.exercises, exerciseId, 'Exercise');
  const saved = account.db.weight_mappings[exerciseId];
  const reference = saved?.reference_machine_id ?? null;
  return {
    enabled: Boolean(saved?.enabled && reference),
    reference_machine_id: reference,
    machines: machineUsage(account, exerciseId)
      .reverse()
      .map((photo) => {
        const pair = photo.id === reference ? null : saved?.machines.find((item: Row) => item.id === photo.id);
        return {
          id: photo.id,
          caption: photo.caption,
          thumbnail_url: photo.thumbnail_url,
          workout_count: photo.workout_count,
          last_used_date: photo.last_used_date,
          machine_kg: pair?.machine_kg ?? null,
          reference_kg: pair?.reference_kg ?? null,
        };
      }),
  };
}

function lastMachines(account: Account, exerciseId: string): Row[] {
  for (const workout of account.newestFirst())
    for (const movement of workout.movements)
      if (movement.exercise_id === exerciseId && movement.machine_photos.length) return movement.machine_photos;
  return [];
}

// Cardio

const CARDIO_METRICS = [
  'calories_kcal',
  'average_heart_rate_bpm',
  'distance_km',
  'average_speed_kph',
  'average_steps_per_minute',
  'incline_percent',
  'average_power_watts',
  'average_mets',
  'elevation_gain_m',
];

const cardioRead = (account: Account, id: string): Row => {
  account.touch();
  return cardioSessions(account).find((row) => row.id === id)!;
};

function createCardio(account: Account, body: Row): Row {
  if (!(body.duration_minutes >= 1)) throw invalid('Enter how long the session was.');
  const row: Row = {
    ...clone(account.shapes.cardio),
    ...Object.fromEntries(CARDIO_METRICS.map((name) => [name, body[name] ?? null])),
    id: account.newId(),
    session_date: body.session_date,
    activity_type: body.activity_type,
    duration_minutes: body.duration_minutes,
    zone: body.zone ?? null,
    qualifies_zone2: body.zone === 'Zone 2' || Boolean(body.qualifies_zone2),
    intensity: body.intensity ?? null,
    notes: text(body.notes),
    created_at: account.timestamp(),
    updated_at: account.timestamp(),
    source_workout_id: null,
    source_movement_index: null,
  };
  if (body.exercise_id) {
    const exercise = account.exercise(body.exercise_id);
    if (exercise.kind !== 'cardio') throw refuse(422, 'Choose a cardio exercise.');
    const workout: Row = {
      ...clone(account.shapes.workout),
      id: account.newId(),
      created_at: account.timestamp(),
      revision: 1,
      is_sample: false,
      photos: [],
      trained_with: [],
      trained_with_count: 0,
    };
    writeWorkout(account, workout, {
      name: `${exercise.name} cardio`,
      workout_date: body.session_date,
      category: 'cardio',
      duration_minutes: body.duration_minutes,
      movements: [
        {
          exercise_id: exercise.id,
          notes: body.notes,
          sets: [
            {
              duration_seconds: body.duration_minutes * 60,
              distance_km: body.distance_km,
              calories_kcal: body.calories_kcal,
              average_heart_rate_bpm: body.average_heart_rate_bpm,
              speed_kph: body.average_speed_kph,
              steps_per_minute: body.average_steps_per_minute,
              incline_percent: body.incline_percent,
              completed: true,
            },
          ],
        },
      ],
    });
    account.db.workouts.push(workout);
    Object.assign(row, {
      activity_type: exercise.name,
      intensity: null,
      qualifies_zone2: body.zone === 'Zone 2',
      exercise_id: exercise.id,
      source_workout_id: workout.id,
      source_movement_index: 0,
    });
  }
  account.db.cardio.unshift(row);
  return cardioRead(account, row.id);
}

function updateCardio(account: Account, id: string, body: Row): Row {
  const row = find(account.db.cardio, id, 'Cardio session');
  if (row.source_workout_id) throw refuse(409, 'Edit imported cardio in its workout.');
  Object.assign(row, {
    session_date: body.session_date,
    activity_type: body.activity_type,
    duration_minutes: body.duration_minutes,
    notes: text(body.notes),
    intensity: body.intensity ?? row.intensity,
    updated_at: account.timestamp(),
    ...Object.fromEntries(CARDIO_METRICS.filter((name) => name in body).map((name) => [name, body[name]])),
    ...(body.zone && { zone: body.zone, qualifies_zone2: body.zone === 'Zone 2' }),
  });
  return cardioRead(account, id);
}

/** Changes a session's figures, and those of the workout sets it was made from. */
function updateCardioMetrics(account: Account, id: string, body: Row): Row {
  const row = find(account.db.cardio, id, 'Cardio session');
  const fields = CARDIO_METRICS.filter((name) => name in body);
  for (const name of fields) row[name] = body[name];
  row.updated_at = account.timestamp();
  const workout = account.db.workouts.find((item) => item.id === row.source_workout_id);
  const sets: Row[] = (workout?.movements[row.source_movement_index]?.sets ?? []).filter((set: Row) => set.completed);
  if (workout && sets.length) {
    const seconds = sum(sets.map((set) => set.duration_seconds ?? 0));
    const share = (field: string, value: number | null, places: number) => {
      let left = value ?? 0;
      sets.forEach((set, index) => {
        if (value === null) set[field] = null;
        else if (index === sets.length - 1) set[field] = round(left, places);
        else {
          set[field] = round(value * (seconds ? (set.duration_seconds ?? 0) / seconds : 1 / sets.length), places);
          left -= set[field];
        }
      });
    };
    const copied: Record<string, string> = {
      average_heart_rate_bpm: 'average_heart_rate_bpm',
      average_speed_kph: 'speed_kph',
      average_steps_per_minute: 'steps_per_minute',
      incline_percent: 'incline_percent',
    };
    for (const name of fields)
      if (name === 'calories_kcal') share('calories_kcal', row[name], 0);
      else if (name === 'distance_km') share('distance_km', row[name], 3);
      else if (copied[name]) for (const set of sets) set[copied[name]] = row[name];
    if (fields.some((name) => name in copied || name === 'calories_kcal' || name === 'distance_km'))
      workout.revision += 1;
  }
  return cardioRead(account, id);
}

// Body

function saveMeasurement(account: Account, body: Row): Row {
  if (!(body.weight_kg > 0 && body.weight_kg <= 500)) throw invalid('Enter a weight up to 500 kg.');
  const values = { weight_kg: body.weight_kg, body_fat_pct: body.body_fat_pct ?? null, notes: text(body.notes) };
  const { measurements } = account.db;
  const existing = measurements.find((row) => row.measurement_date === body.measurement_date);
  if (existing) return Object.assign(existing, values, { is_sample: false });
  const row = {
    id: account.newId(),
    measurement_date: body.measurement_date,
    ...values,
    is_sample: false,
    created_at: account.timestamp(),
  };
  measurements.push(row);
  measurements.sort((a, b) => byText(b.measurement_date, a.measurement_date));
  return row;
}

function saveGoal(account: Account, body: Row, id: string | null): Row {
  const { goals } = account.db;
  const goal: Row = id
    ? find(goals, id, 'Body-weight goal')
    : { id: account.newId(), created_at: account.timestamp() };
  if (body.target_date < body.start_date) throw invalid('Target date must be on or after the start date.');
  const [low, high] = [body.maintenance_min_kg ?? null, body.maintenance_max_kg ?? null];
  if ((low === null) !== (high === null)) throw invalid('Enter both maintenance range limits.');
  if (low !== null && low >= high) throw invalid('Maintenance minimum must be below the maximum.');
  const middle = low === null ? null : (low + high) / 2;
  if (body.active !== false) for (const other of goals) other.active = false;
  Object.assign(goal, {
    start_date: body.start_date,
    target_date: body.target_date,
    start_weight_kg: middle ?? body.start_weight_kg,
    target_weight_kg: middle ?? body.target_weight_kg,
    maintenance_min_kg: low,
    maintenance_max_kg: high,
    active: body.active !== false,
  });
  if (!id) goals.unshift(goal);
  return goal;
}

// Exercises

function creditsRead(account: Account, exercise: Row) {
  const today = account.today();
  const list = (partial?: boolean) =>
    muscleCredits(exercise, today, partial).map(([muscle_name, sets]) => ({ muscle_name, sets }));
  exercise.muscle_set_credits = list();
  exercise.default_muscle_set_credits = list(true);
}

const contributions = (credits: Row[]) =>
  credits.map(({ muscle_name, sets }) => ({
    muscle_name,
    role: sets === 1 ? 'primary' : 'secondary',
    contribution_factor: sets,
  }));

const nameTaken = (account: Account, name: string, except?: string) =>
  account.db.exercises.some(
    (item) => item.id !== except && item.name.toLowerCase() === name.toLowerCase(),
  );

function createExercise(account: Account, body: Row): Row {
  const name = text(body.name);
  if (!name) throw invalid('Enter an exercise name.');
  if (nameTaken(account, name)) throw refuse(409, 'An exercise with that name already exists.');
  const cardio = body.kind === 'cardio' || body.category === 'cardio';
  const credits = body.muscle_set_credits ?? [{ muscle_name: body.muscle_group, sets: body.muscle_set_credit ?? 1 }];
  const exercise: Row = {
    ...clone(account.db.exercises[0]),
    id: account.newId(),
    name,
    category: body.category,
    kind: body.kind ?? 'strength',
    muscle_group: cardio ? body.muscle_group : credits[0].muscle_name,
    equipment: text(body.equipment),
    is_custom: true,
    is_favorite: false,
    hidden: false,
    merged_from_ids: [],
    alternative_names: [],
    partial_set_weeks: [],
    extra_reps_enabled: false,
    muscle_contributions: cardio ? [] : contributions(credits),
  };
  creditsRead(account, exercise);
  account.db.exercises.push(exercise);
  account.db.exercises.sort((a, b) => byText(a.name, b.name));
  return exercise;
}

function updateExercise(account: Account, id: string, body: Row): Row {
  const exercise = find(account.db.exercises, id, 'Exercise');
  if (body.name != null && body.name !== exercise.name) {
    if (!exercise.is_custom) throw refuse(422, 'Only your own exercises can be renamed.');
    if (nameTaken(account, body.name.trim(), id)) throw refuse(409, 'An exercise with that name already exists.');
    exercise.name = body.name.trim();
    // The server mirrors every workout's cardio again.
    for (const row of account.db.cardio)
      if (row.source_workout_id)
        Object.assign(row, { intensity: 'Imported from workout', activity_type: account.exercise(row.exercise_id).name });
  }
  if ('equipment' in body || body.muscle_set_credits) {
    if (!exercise.is_custom) throw refuse(422, 'Only your own exercises can be changed.');
    if ('equipment' in body) exercise.equipment = text(body.equipment);
    if (body.muscle_set_credits) {
      exercise.muscle_contributions = contributions(body.muscle_set_credits);
      exercise.muscle_group = body.muscle_set_credits[0].muscle_name;
      creditsRead(account, exercise);
    }
  }
  if (body.hidden != null) exercise.hidden = body.hidden;
  if (body.extra_reps_enabled != null) exercise.extra_reps_enabled = body.extra_reps_enabled;
  return exercise;
}

function partialSets(account: Account, id: string, body: Row): Row {
  const exercise = find(account.db.exercises, id, 'Exercise');
  const start = account.db.preferences.week_start;
  const week = startOfWeek(body.week_start ?? account.today(), start);
  if (week > startOfWeek(account.today(), start)) throw refuse(422, 'Choose this week or an earlier week.');
  exercise.partial_set_weeks = [
    ...exercise.partial_set_weeks.filter((item: Row) => item.week_start !== week),
    { week_start: week, enabled: body.partial_sets_enabled },
  ].sort((a, b) => byText(a.week_start, b.week_start));
  const latest = exercise.partial_set_weeks[exercise.partial_set_weeks.length - 1];
  exercise.partial_sets_enabled = latest?.enabled ?? exercise.partial_sets_default;
  creditsRead(account, exercise);
  return exercise;
}

/** A saved plan's exercises after a merge. Two entries with rep ranges of their own stay two. */
function movePlanned(movements: Row[], id: string, targetId: string, cardio: boolean): Row[] {
  if (!movements.some((movement) => movement.exercise_id === id)) return movements;
  const kept: Row[] = [];
  let first: Row | null = null;
  for (const movement of movements) {
    if (movement.exercise_id === id) movement.exercise_id = targetId;
    if (movement.exercise_id === targetId && !cardio) {
      if (first) {
        const ranges = [first, movement].map((item) => item.rep_range).filter(Boolean);
        const sets: Row[] = [...first.sets, ...movement.sets];
        if (sets.length <= 50 && ranges.every((item) => JSON.stringify(item) === JSON.stringify(ranges[0]))) {
          Object.assign(first, { sets, rep_range: ranges[0] ?? null });
          continue;
        }
      }
      first ??= movement;
    }
    kept.push(movement);
  }
  return kept;
}

function mergeExercise(account: Account, id: string, targetId: string): Row {
  const source = find(account.db.exercises, id, 'Exercise');
  const target = find(account.db.exercises, targetId, 'Exercise');
  if (source.id === target.id) throw refuse(422, 'Choose two different exercises.');
  if (!source.is_custom) throw refuse(422, 'Only a custom exercise can be merged into another exercise.');
  if (source.kind !== target.kind) throw refuse(422, 'Choose two strength exercises or two cardio exercises.');
  const equipment = (item: Row) => (item.equipment ?? '').toLowerCase().replace(/[-_\s]+/g, ' ').trim();
  if (equipment(source) !== equipment(target)) throw refuse(422, 'Exercises must use the same equipment to merge.');
  const muscles = (item: Row) =>
    (item.muscle_contributions.length
      ? item.muscle_contributions.map((credit: Row) => credit.muscle_name)
      : [item.muscle_group]
    )
      .map((name: string) => name.toLowerCase())
      .sort()
      .join();
  if (muscles(source) !== muscles(target))
    throw refuse(422, 'Exercises must have the same muscle groups to merge.');
  const cardio = target.kind === 'cardio';
  for (const workout of account.db.workouts) {
    const moved = workout.movements.filter((movement: Row) => movement.exercise_id === id);
    const both = moved.length && workout.movements.some((movement: Row) => movement.exercise_id === targetId);
    for (const movement of moved) movement.exercise_id = targetId;
    if (!both || cardio) continue;
    // The entries that are left keep their order numbers, so cardio sessions stay with theirs.
    workout.movements = exercisesOnce(account, workout.movements);
    const order = workout.movements.map((movement: Row) => movement.order_index);
    numberWorkout(workout);
    workout.movements.forEach((movement: Row, index: number) => (movement.order_index = order[index]));
  }
  for (const plan of [...account.db.routines.flatMap((routine) => routine.days), ...account.db.workout_type_exercises])
    plan.movements = movePlanned(plan.movements, id, targetId, cardio);
  target.merged_from_ids = [...(target.merged_from_ids ?? []), id, ...(source.merged_from_ids ?? [])];
  drop(account.db.exercises, source);
  return target;
}

// Workout types, split and routines

const BUILT_IN = ['upper', 'lower', 'push', 'pull', 'full_body', 'cardio', 'other'];

function saveType(account: Account, body: Row, id: string | null): Row {
  const { workout_types: types, workout_type_colors: colors } = account.db as unknown as Record<string, Row[] & Row>;
  const name = text(body.name);
  // The built-in ones keep their order; the member's own follow by name.
  const byName = () => types.sort((a, b) => (a.is_custom && b.is_custom ? byText(a.name, b.name) : +a.is_custom - +b.is_custom));
  if (name && types.some((item) => item.id !== id && item.name.toLowerCase() === name.toLowerCase()))
    throw refuse(409, 'A workout type with this name already exists.');
  if (!id) {
    if (!name) throw invalid('Enter a name.');
    const type = { id: account.newId(), name, color: body.color, is_custom: true, archived: false };
    types.push(type);
    byName();
    return type;
  }
  const type = types.find((item) => item.id === id);
  if (!type) throw refuse(404, 'Workout type was not found.');
  if (name && name !== type.name) {
    if (BUILT_IN.includes(id)) throw refuse(422, 'Built-in workout type names cannot be changed.');
    type.name = name;
    byName();
  }
  if (body.color) {
    type.color = body.color;
    if (BUILT_IN.includes(id)) colors[id] = body.color;
  }
  if (body.archived != null) type.archived = body.archived;
  return type;
}

function checkTypes(account: Account, days: Row[], active = true) {
  const types = new Map(account.db.workout_types.map((item) => [item.id, item]));
  for (const day of days)
    for (const id of [day.workout_type_id, ...(day.extra_workout_type_ids ?? [])])
      if (id && (!types.has(id) || (active && types.get(id)!.archived)))
        throw refuse(422, 'Choose an active workout type for every workout day.');
}

const splitStep = (day: Row) => ({
  workout_type_id: day.workout_type_id ?? null,
  extra_workout_type_ids: day.extra_workout_type_ids ?? [],
});

function saveSplit(account: Account, body: Row, routineId: string | null = null) {
  const name = text(body.name);
  if (!name) throw invalid('Enter a split name.');
  if (!body.steps?.length) throw invalid('Add at least one day.');
  account.db.split = {
    name,
    enabled: body.enabled !== false,
    start_date: body.start_date,
    progression: body.progression ?? 'calendar',
    steps: body.steps.map(splitStep),
    routine_id: routineId,
  };
}

export function routineRead(account: Account, routine: Row): Row {
  return { ...routine, days: routine.days.map((day: Row) => readRoutineDay(account, day)) };
}

function saveRoutine(account: Account, body: Row, id: string | null): Row {
  const { db } = account;
  if (!id && db.routines.length >= 20) throw refuse(422, 'You can save up to 20 splits.');
  const name = text(body.name);
  if (!name) throw invalid('Enter a split name.');
  checkTypes(account, body.days);
  const { schedule, ...content } = clone(body);
  const routine: Row = {
    ...content,
    name,
    id: id ?? account.newId(),
    days: content.days.map((day: Row) => ({
      ...splitStep(day),
      movements: (day.movements ?? []).map((movement: Row) => ({
        ...movement,
        exercise_id: account.exercise(movement.exercise_id).id,
      })),
    })),
  };
  const index = db.routines.findIndex((item) => item.id === routine.id);
  if (id && index < 0) throw refuse(404, 'Split not found.');
  if (index < 0) db.routines.push(routine);
  else db.routines[index] = { ...db.routines[index], ...routine };
  db.routines.sort((a, b) => byText(a.id, b.id));
  if (schedule) saveSplit(account, { ...schedule, name, steps: routine.days }, routine.id);
  else if (db.split?.routine_id === routine.id) Object.assign(db.split!, { name, steps: routine.days.map(splitStep) });
  return routineRead(account, routine);
}

/** A split saved before the split library, as a friend sees it. */
export function routinesOf(account: Account): Row[] {
  const { split } = account.db;
  const own = account.db.routines.map((item) => routineRead(account, item));
  if (!split || split.routine_id) return own;
  const legacy = {
    id: 'current-split',
    name: split.name,
    days: split.steps.map((step: Row) => ({ ...splitStep(step), movements: [] })),
  };
  return [routineRead(account, legacy), ...own];
}

export function copyRoutine(account: Account, source: Row, from: Account): Row {
  const ownType = (id: string | null) => {
    if (!id) return null;
    const original = from.db.workout_types.find((item) => item.id === id)!;
    const match = account.db.workout_types.find(
      (item) => !item.archived && item.name.toLowerCase() === original.name.toLowerCase(),
    );
    return (match ?? saveType(account, original, null)).id;
  };
  const ownExercise = (id: string) => {
    const original = from.exercise(id);
    const match = account.db.exercises.find(
      (item) => item.name.toLowerCase() === original.name.toLowerCase() && item.kind === original.kind,
    );
    if (match) return match.id;
    const copy = { ...clone(original), id: account.newId(), is_custom: true, is_favorite: false, merged_from_ids: [] };
    account.db.exercises.push(copy);
    return copy.id;
  };
  return saveRoutine(
    account,
    {
      ...source,
      days: source.days.map((day: Row) => ({
        workout_type_id: ownType(day.workout_type_id),
        extra_workout_type_ids: (day.extra_workout_type_ids ?? []).map(ownType),
        movements: day.movements.map(({ exercise: _, ...movement }: Row) => ({
          ...movement,
          exercise_id: ownExercise(movement.exercise_id),
        })),
      })),
    },
    null,
  );
}

function captureSplit(account: Account): Row {
  const { split } = account.db;
  if (!split) throw refuse(422, 'Save a training split first.');
  return saveRoutine(
    account,
    {
      name: split.name,
      days: split.steps.map((step: Row) => {
        const source =
          step.workout_type_id &&
          account.newestFirst().find((row) => (row.workout_type_id ?? row.category) === step.workout_type_id);
        return {
          ...splitStep(step),
          movements: (source ? source.movements : [])
            .map((movement: Row) => ({
              exercise_id: movement.exercise_id,
              sets: movement.sets
                .filter((set: Row) => set.completed)
                .map((set: Row) => ({
                  reps: set.reps,
                  weight_kg: set.weight_kg,
                  duration_seconds: set.duration_seconds,
                  distance_km: set.distance_km,
                  rest_seconds: set.rest_seconds,
                  set_type: set.set_type,
                })),
            }))
            .filter((movement: Row) => movement.sets.length),
        };
      }),
    },
    null,
  );
}

function deleteRoutine(account: Account, id: string) {
  const { db } = account;
  const routine = db.routines.find((item) => item.id === id);
  if (!routine) throw refuse(404, 'Split not found.');
  drop(db.routines, routine);
  if (db.split?.routine_id === id) {
    if (db.split!.enabled) db.split!.routine_id = null;
    else db.split = null;
  }
}

// Training blocks and fresh starts

function saveBlock(account: Account, body: Row, id: string | null) {
  const { blocks } = account.db.blocks;
  const name = text(body.name);
  if (!name) throw invalid('Enter a block name.');
  if (body.planned_end_date && body.planned_end_date <= body.start_date)
    throw invalid('The planned end must be after the start date.');
  const future = body.start_date > addDays(account.today(), 1);
  const taken = blocks.some((block: Row) => block.id !== id && block.start_date === body.start_date);
  if (id) {
    const block = blocks.find((item: Row) => item.id === id);
    if (!block) throw refuse(404, 'Training block was not found.');
    if (future || taken) throw refuse(422, 'Choose a unique start date that is not in the future.');
    Object.assign(block, { name, start_date: body.start_date, planned_end_date: body.planned_end_date ?? null });
    if ('deload' in body) block.deload = body.deload;
    if ('color' in body) block.color = body.color;
    return;
  }
  if (future) throw refuse(422, 'The start date cannot be in the future.');
  if (taken) throw refuse(422, 'A training block already starts on that date.');
  blocks.push({
    id: account.newId(),
    name,
    start_date: body.start_date,
    planned_end_date: body.planned_end_date ?? null,
    deload: body.deload ?? false,
    color: body.color ?? null,
  });
}

function addFreshStart(account: Account, list: 'fresh_starts' | 'body_fresh_starts', day: string) {
  const starts = account.db.blocks[list];
  if (day > addDays(account.today(), 1)) throw refuse(422, 'A fresh start cannot be in the future.');
  if (starts.includes(day)) throw refuse(422, 'A fresh start already begins on that date.');
  starts.push(day);
}

function removeFreshStart(account: Account, list: 'fresh_starts' | 'body_fresh_starts', day: string) {
  const starts: string[] = account.db.blocks[list];
  if (!starts.includes(day)) throw refuse(404, 'Fresh start was not found.');
  starts.splice(starts.indexOf(day), 1);
}

/** Notices only move forward. */
function mergeNotices(stored: Row, update: Row): Row {
  const key = (version: string) => version.split('.').map((part) => part.padStart(5, '0')).join('.');
  const later = (a: string | null, b: string | null, by = (value: string) => value) =>
    !a ? (b ?? null) : !b ? a : by(b) > by(a) ? b : a;
  return {
    ...stored,
    release_seen: later(stored.release_seen, update.release_seen, key),
    weekly_review_seen: later(stored.weekly_review_seen, update.weekly_review_seen),
  };
}

/** Applies a save about the member's own data and returns the server's answer, or undefined when
 * it is not one of these. `parts` is the path after /api. */
export function write(account: Account, method: string, parts: string[], query: URLSearchParams, body: Row): unknown {
  const { db } = account;
  const [area, id = '', action = ''] = parts;
  const onDate = query.get('on_date') ?? account.today();
  switch (`${method} ${area}`) {
    case 'POST workouts':
      return id ? undefined : account.workoutRead(createWorkout(account, body));
    case 'PUT workouts':
      return account.workoutRead(updateWorkout(account, id, body));
    case 'DELETE workouts':
      if (id === 'import') return undefined;
      return removeWorkout(account, id) ?? null;
    case 'DELETE workout-photos':
      for (const workout of db.workouts)
        if (workout.photos.some((photo: Row) => photo.id === id)) {
          workout.photos = workout.photos.filter((photo: Row) => photo.id !== id);
          workout.updated_at = account.timestamp();
        }
      return null;
    case 'POST cardio':
      return id ? undefined : createCardio(account, body);
    case 'PUT cardio':
      return updateCardio(account, id, body);
    case 'PATCH cardio':
      return updateCardioMetrics(account, id, body);
    case 'DELETE cardio': {
      const row = find(db.cardio, id, 'Cardio session');
      if (row.source_workout_id) throw refuse(409, 'Delete imported cardio from its workout.');
      drop(db.cardio, row);
      return null;
    }
    case 'POST body-measurements':
      return id ? undefined : saveMeasurement(account, body);
    case 'DELETE body-measurements':
      drop(db.measurements, find(db.measurements, id, 'Body measurement'));
      return null;
    case 'PUT body-sizes': {
      db.body_sizes = [...db.body_sizes.filter((row) => row.measurement_date !== body.measurement_date), body].sort(
        (a, b) => byText(b.measurement_date, a.measurement_date),
      );
      return body;
    }
    case 'DELETE body-sizes':
      if (!db.body_sizes.some((row) => row.measurement_date === id))
        throw refuse(404, 'Body measurements not found.', 'not_found');
      db.body_sizes = db.body_sizes.filter((row) => row.measurement_date !== id);
      return null;
    case 'POST body-weight-goals':
      return saveGoal(account, body, null);
    case 'PUT body-weight-goals':
      return saveGoal(account, body, id);
    case 'DELETE body-weight-goals':
      drop(db.goals, find(db.goals, id, 'Body-weight goal'));
      return null;
    case 'POST exercises':
      if (!id) return createExercise(account, body);
      return action === 'merge' ? mergeExercise(account, id, body.target_exercise_id) : undefined;
    case 'PATCH exercises':
      if (action === 'favorite')
        return Object.assign(find(db.exercises, id, 'Exercise'), { is_favorite: body.is_favorite });
      if (action === 'partial-sets') return partialSets(account, id, body);
      return updateExercise(account, id, body);
    case 'PUT exercises': {
      find(db.exercises, id, 'Exercise');
      if (action === 'machine-settings') {
        const photo = query.get('machine_photo_id');
        db.machine_settings[photo ? `${id}:${photo}` : id] = { settings: body.settings };
        return { settings: body.settings };
      }
      if (action !== 'weight-mapping') return undefined;
      if (body.enabled && !body.reference_machine_id) throw invalid('Choose a reference machine.');
      db.weight_mappings[id] = body;
      account.touch();
      return readMapping(account, id);
    }
    case 'PATCH machine-photos': {
      const photo = find(db.machine_photos, id, 'Machine photo');
      photo.caption = text(body.caption);
      for (const workout of db.workouts)
        for (const movement of workout.movements)
          for (const pinned of movement.machine_photos) if (pinned.id === id) pinned.caption = photo.caption;
      return machineRead(photo);
    }
    case 'DELETE machine-photos': {
      drop(db.machine_photos, find(db.machine_photos, id, 'Machine photo'));
      for (const workout of db.workouts)
        for (const movement of workout.movements) {
          movement.machine_photos = movement.machine_photos.filter((photo: Row) => photo.id !== id);
          for (const set of movement.sets) if (set.machine_photo_id === id) set.machine_photo_id = null;
        }
      return null;
    }
    case 'PUT training-preferences': {
      const { weekly_muscle_set_goal: goal, weekly_muscle_set_goals: goals, extra_reps_enabled: reps, ...rest } = body;
      if (rest.week_start !== db.preferences.week_start && (db.workouts.length || db.cardio.length || db.measurements.length))
        db.awards_week_start ??= db.preferences.week_start;
      Object.assign(
        db.preferences,
        known(db.preferences, rest),
        goal != null && { weekly_muscle_set_goal: goal },
        goals != null && { weekly_muscle_set_goals: goals },
        reps != null && { extra_reps_enabled: reps },
      );
      return db.preferences;
    }
    case 'PUT cardio-preferences':
      db.cardio_preferences = { ...db.cardio_preferences, ...body };
      db.preferences.zone2_goal_minutes = body.goals?.find((goal: Row) => goal.zone === 2)?.minutes ?? 150;
      return db.cardio_preferences;
    case 'PUT home-layout': {
      const missing = db.home_layout.order.filter((section: string) => !body.order.includes(section));
      db.home_layout = { ...db.home_layout, ...body, order: [...body.order, ...missing] };
      return db.home_layout;
    }
    case 'PUT sharing':
      if (id === 'lifts') {
        db.lifts = body.exercise_ids;
        return { exercise_ids: db.lifts };
      }
      if (id) return undefined;
      Object.assign(db.sharing, known(db.sharing, body));
      return db.sharing;
    case 'PUT app-notices':
      db.app_notices = mergeNotices(db.app_notices, body);
      return db.app_notices;
    case 'PUT tips': {
      const { generation, ...stored } = db.tips;
      db.tips = { ...mergeTipStates(stored, body), generation };
      return db.tips;
    }
    case 'PUT workout-auto-save':
      db.auto_save = { ...db.auto_save, ...body };
      return db.auto_save;
    case 'PUT workout-type-colors': {
      Object.assign((db as unknown as Row).workout_type_colors, body);
      for (const type of db.workout_types) if (body[type.id]) type.color = body[type.id];
      return body;
    }
    case 'POST workout-types':
      return saveType(account, body, null);
    case 'PATCH workout-types':
      return saveType(account, body, id);
    case 'DELETE workout-types':
      return saveType(account, { archived: true }, id) && null;
    case 'PUT workout-type-exercises': {
      const rows = db.workout_type_exercises.filter((row) => row.workout_type_id !== id);
      const saved = { workout_type_id: id, movements: body.movements };
      db.workout_type_exercises = body.movements.length ? [...rows, saved] : rows;
      return readRoutineDay(account, saved);
    }
    case 'PUT training-split':
      if (id === 'position') {
        moveSplit(account, body.step, onDate);
        return splitRead(account, onDate);
      }
      checkTypes(account, body.steps ?? [], body.enabled !== false);
      saveSplit(account, body);
      return splitRead(account, onDate);
    case 'POST routines':
      if (id === 'from-split') return captureSplit(account);
      if (action === 'use') {
        const routine = db.routines.find((item) => item.id === id);
        if (!routine) throw refuse(404, 'Split not found.');
        saveSplit(account, { ...body, enabled: true, name: routine.name, steps: routine.days }, id);
        return splitRead(account, onDate);
      }
      return id ? undefined : saveRoutine(account, body, null);
    case 'PUT routines':
      return saveRoutine(account, body, id);
    case 'DELETE routines':
      deleteRoutine(account, id);
      return null;
    case 'POST training-blocks':
      if (id === 'fresh-starts') addFreshStart(account, 'fresh_starts', body.start_date);
      else if (id === 'body-fresh-starts') addFreshStart(account, 'body_fresh_starts', body.start_date);
      else saveBlock(account, body, null);
      account.touch();
      return account.blocks();
    case 'PUT training-blocks':
      saveBlock(account, body, id);
      account.touch();
      return account.blocks();
    case 'DELETE training-blocks':
      if (id === 'fresh-starts') removeFreshStart(account, 'fresh_starts', action);
      else if (id === 'body-fresh-starts') removeFreshStart(account, 'body_fresh_starts', action);
      else {
        const { blocks } = db.blocks;
        const block = blocks.find((item: Row) => item.id === id);
        if (!block) throw refuse(404, 'Training block was not found.');
        drop(blocks, block);
      }
      account.touch();
      return account.blocks();
    default:
      return undefined;
  }
}

export { lastMachines, readMapping };

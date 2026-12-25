/** Personal records and an exercise's history: training_metrics.py and tracker.py, in short. */
import { paceDistances, recordDistance, timeOver } from '../../frontend/src/cardioRecords';
import {
  bodyweightLookup,
  countedWeight,
  estimatedMax,
  loadKind,
  relativeStrength,
  strengthForSize,
} from '../../frontend/src/relativeStrength';
import type { Account } from './account';
import { addDays, groupBy, round, type Row, Refusal, sum } from './lib';

const KG_TO_LB = 2.2046226218;

const isWarmup = (set: Row) => set.set_type === 'warmup' || set.warmup;
export const isWorkingSet = (set: Row) =>
  Boolean(set.completed && !isWarmup(set) && (!set.failed || (set.reps ?? 0) > 0));
export const workingSets = (movement: Row): Row[] => movement.sets.filter(isWorkingSet);
export const isPrEligible = (set: Row) => {
  if (!set.completed || isWarmup(set) || set.set_type === 'drop') return false;
  return set.failed ? set.target_reps != null && (set.reps ?? 0) >= set.target_reps : true;
};
export const setVolume = (set: Row) => (set.weight_kg ?? 0) * (set.reps ?? 0);
const epley = (weight: number, reps: number) =>
  reps < 1 || reps > 30 ? 0 : weight * (1 + reps / 30);
const normalizedWeight = (kg: number, unit: string) =>
  round(unit === 'lb' ? kg * KG_TO_LB : kg, 1);

interface Bests {
  distance: number;
  duration: number;
  times: Map<number, number>;
}
const newBests = (): Bests => ({ distance: -1, duration: -1, times: new Map() });

/** Counts a cardio set into the bests and returns the records it beat. */
function addCardio(bests: Bests, set: Row, distances: number[]): Array<[string, number | null]> {
  const beaten: Array<[string, number | null]> = [];
  const duration = set.duration_seconds > 0 ? set.duration_seconds : null;
  const distance = set.distance_km > 0 ? recordDistance(set.distance_km) : null;
  if (distance !== null) {
    if (bests.distance >= 0 && distance > bests.distance) beaten.push(['distance', null]);
    bests.distance = Math.max(bests.distance, distance);
  }
  if (duration !== null) {
    if (bests.duration >= 0 && duration > bests.duration) beaten.push(['duration', null]);
    bests.duration = Math.max(bests.duration, duration);
  }
  if (distance !== null && duration !== null)
    for (const target of distances) {
      if (distance < target) break;
      const time = timeOver(duration, set.distance_km, target);
      const best = bests.times.get(target);
      if (best !== undefined && time < best) beaten.push(['pace', target]);
      bests.times.set(target, best === undefined ? time : Math.min(best, time));
    }
  return beaten;
}

export interface RecordEvent {
  workout: Row;
  movement: Row;
  set: Row;
  type: string;
  paceKm: number | null;
  value: number;
  unit: string;
  normalizedWeight: number | null;
  formula: string | null;
  bodyweight: number | null;
}

type Lookup = (day: string, recorded?: number | null) => number | null;
type LoadedExercise = Parameters<typeof loadKind>[0];

/** What a set's estimates count: its weight, or on an assisted lift the body less the help. */
function liftedWeight(set: Row, day: string, assisted: boolean, lookup: Lookup): number {
  if (!assisted) return set.weight_kg ?? 0;
  const bodyweight = lookup(day, set.bodyweight_kg);
  return bodyweight === null || set.weight_kg == null ? 0 : Math.max(bodyweight - set.weight_kg, 0);
}

/** `workouts` oldest first. A first attempt sets each exercise's baseline. */
export function recordEvents(account: Account, workouts: Row[], lookup: Lookup): RecordEvent[] {
  const unit = account.db.preferences.preferred_weight_unit;
  const factors = account.weightFactors();
  const strength = new Map<string, { relative: number; estimate: number }>();
  const cardio = new Map<string, Bests>();
  const events: RecordEvent[] = [];
  for (const workout of workouts)
    for (const movement of workout.movements) {
      const exercise = account.exercise(movement.exercise_id);
      if (exercise.kind === 'cardio') {
        let bests = cardio.get(exercise.id);
        if (!bests) cardio.set(exercise.id, (bests = newBests()));
        const distances = paceDistances(exercise.name);
        for (const set of movement.sets) {
          if (!set.completed || isWarmup(set)) continue;
          for (const [type, paceKm] of addCardio(bests, set, distances)) {
            const base = { workout, movement, set, type, paceKm, formula: null, bodyweight: null };
            if (type === 'distance')
              events.push({ ...base, value: recordDistance(set.distance_km), unit: 'km', normalizedWeight: null });
            else if (type === 'duration')
              events.push({ ...base, value: set.duration_seconds, unit: 'seconds', normalizedWeight: null });
            else
              events.push({
                ...base,
                value: timeOver(set.duration_seconds, set.distance_km, paceKm!),
                unit: 'seconds',
                normalizedWeight: paceKm,
              });
          }
        }
        continue;
      }
      if (exercise.kind !== 'strength') continue;
      let best = strength.get(exercise.id);
      if (!best) strength.set(exercise.id, (best = { relative: -1, estimate: -1 }));
      const kind = loadKind(exercise as LoadedExercise);
      const carries = kind !== 'plain';
      for (const set of movement.sets) {
        const counted = countedWeight(kind, set.weight_kg);
        if (counted === null || !isPrEligible(set) || !(set.reps > 0)) continue;
        const load = counted * (factors[exercise.id]?.[set.machine_photo_id] ?? 1);
        const bodyweight = lookup(workout.workout_date, set.bodyweight_kg);
        const estimate = estimatedMax(load, set.reps);
        const ratio = strengthForSize(load, set.reps, bodyweight, carries);
        const weight = normalizedWeight(set.weight_kg ?? 0, unit);
        const base = { workout, movement, set, paceKm: null, normalizedWeight: weight, bodyweight };
        if (ratio !== null) {
          if (best.relative >= 0 && ratio > best.relative)
            events.push({
              ...base,
              type: 'relative_strength',
              value: strengthForSize(counted, set.reps, bodyweight, carries) ?? 0,
              unit: '× BW',
              formula: 'estimated 1RM / bodyweight',
            });
          best.relative = Math.max(best.relative, ratio);
        } else if (bodyweight === null && estimate !== null) {
          if (best.estimate >= 0 && estimate > best.estimate)
            events.push({
              ...base,
              type: 'estimated_1rm',
              value: normalizedWeight(estimatedMax(counted, set.reps) ?? 0, unit),
              unit,
              formula: 'estimated 1RM',
            });
        }
        if (estimate !== null) best.estimate = Math.max(best.estimate, estimate);
      }
    }
  return events;
}

const SCOPES: Row = { all_time: 0, fresh_start: 1, block: 2 };

function recordRead(account: Account, event: RecordEvent, scope: Row, id: string): Row {
  return {
    id,
    scope: 'all_time',
    block_id: null,
    block_name: null,
    fresh_start_date: null,
    ...scope,
    exercise_id: event.movement.exercise_id,
    workout_id: event.workout.id,
    set_id: event.set.id,
    achieved_date: event.workout.workout_date,
    record_type: event.type,
    value: event.value,
    unit: event.unit,
    normalized_weight: event.normalizedWeight,
    weight_kg: event.set.weight_kg,
    bodyweight_kg: event.bodyweight,
    formula: event.formula,
    exercise_name: account.exercise(event.movement.exercise_id).name,
  };
}

/** Every record, newest first, each once under its broadest scope. */
export function allRecords(account: Account): Row[] {
  return account.memo('records', () => {
    const lookup = bodyweightLookup(account.db.measurements as never[]);
    const history = account.savedFirst();
    const allTime = recordEvents(account, history, lookup)
      .map((event) => recordRead(account, event, {}, `r:${event.set.id}:${event.type}${event.paceKm ?? ''}`))
      .reverse();
    const records = allTime;
    const { blocks, fresh_starts: fresh } = account.blocks();
    const scoped = (owned: Row[], scope: Row, prefix: string) => {
      for (const event of recordEvents(account, owned, lookup))
        records.push(
          recordRead(
            account,
            event,
            scope,
            `${prefix}:${event.set.id}:${event.type}${event.paceKm === null ? '' : `:${event.paceKm}`}`,
          ),
        );
    };
    for (const block of blocks)
      scoped(
        history.filter((row) => account.blockOn(row.workout_date)?.id === block.id),
        { scope: 'block', block_id: block.id, block_name: block.name },
        `block:${block.id}`,
      );
    for (const start of fresh)
      scoped(
        history.filter((row) => account.freshStartOn(row.workout_date) === start),
        { scope: 'fresh_start', fresh_start_date: start },
        `fresh:${start}`,
      );
    const key = (record: Row) =>
      `${record.set_id}|${record.record_type}|${record.record_type === 'pace' ? record.normalized_weight : ''}`;
    const broadest = new Map<string, Row>();
    for (const record of records) {
      const kept = broadest.get(key(record));
      if (!kept || SCOPES[record.scope] < SCOPES[kept.scope]) broadest.set(key(record), record);
    }
    return records
      .filter((record) => broadest.get(key(record)) === record)
      .map((record, index) => ({ record, index }))
      .sort((a, b) =>
        a.record.achieved_date === b.record.achieved_date
          ? a.index - b.index
          : a.record.achieved_date < b.record.achieved_date
            ? 1
            : -1,
      )
      .map(({ record }) => record);
  });
}

export function personalRecords(account: Account, query: URLSearchParams): Row[] {
  const exercise = query.get('exercise_id');
  const workout = query.get('workout_id');
  return allRecords(account).filter(
    (record) =>
      (!exercise || record.exercise_id === exercise) &&
      (!workout || record.workout_id === workout) &&
      (record.scope !== 'block' || query.get('include_blocks') === 'true') &&
      (record.scope !== 'fresh_start' || query.get('include_fresh_start') === 'true'),
  );
}

type Best = {
  value: number;
  weight_kg: number;
  reps: number;
  bodyweight_kg: number | null;
  workout_date: string;
  machine_factor: number;
};

class Scope {
  weights = new Map<number, number>();
  heaviest: number | null = null;
  relative: number | null = null;
  strength: Best | null = null;
  estimate: Best | null = null;
  cardio: Bests | null = null;

  read(): Row {
    const cardio = this.cardio ?? newBests();
    const weights = [...this.weights].sort((a, b) => a[0] - b[0]);
    return {
      best_distance_km: cardio.distance >= 0 ? cardio.distance : null,
      best_duration_seconds: cardio.duration >= 0 ? cardio.duration : null,
      best_times: [...cardio.times]
        .sort((a, b) => a[0] - b[0])
        .map(([distance_km, seconds]) => ({ distance_km, seconds })),
      best_relative_strength: this.relative,
      strength_best: this.strength,
      estimate_best: this.estimate,
      best_weight_kg: weights.length ? weights[weights.length - 1][0] : null,
      reps_by_weight: weights.map(([weight_kg, reps]) => ({ weight_kg, reps })),
    };
  }
}

/** One exercise in one workout; exercises merged since then can leave it several movements. */
const sessionRead = ({ workout, movements }: { workout: Row; movements: Row[] }): Row => ({
  workout_id: workout.id,
  workout_date: workout.workout_date,
  workout_name: workout.name,
  movement_notes: [...new Set(movements.map((item) => item.notes).filter(Boolean))].join('\n') || null,
  sets: movements.flatMap((item) => item.sets.filter((set: Row) => set.completed)),
});

/** The last session, the last with a working set, and how many of those the one before it had. */
function latestSessions(sessions: Array<{ workout: Row; movements: Row[] }>): Row {
  const working = sessions
    .map((session) => ({ session, sets: sum(session.movements.map((item) => item.sets.filter((set: Row) => set.completed && !isWarmup(set)).length)) }))
    .filter(({ sets }) => sets);
  return {
    latest: sessions.length ? sessionRead(sessions[0]) : null,
    latest_working: working.length && working[0].session !== sessions[0] ? sessionRead(working[0].session) : null,
    working_sets_before: working.length > 1 && working[1].sets > working[0].sets ? working[1].sets : null,
  };
}

/** Each exercise's history before a day, for live PR badges and set suggestions. */
export function historyBaselines(account: Account, before: string, normalised: boolean): Row[] {
  return account.memo(`baselines:${before}:${normalised}`, () => {
    const factors = normalised ? account.weightFactors() : {};
    const lookup = bodyweightLookup(account.db.measurements as never[]);
    const exercises = new Map<
      string,
      { all: Scope; blocks: Map<string, Scope>; fresh: Map<string, Scope>; sessions: Array<{ workout: Row; movements: Row[] }>; working: number }
    >();
    for (const workout of account.newestFirst()) {
      if (workout.workout_date >= before) continue;
      const block = account.blockOn(workout.workout_date);
      const start = account.freshStartOn(workout.workout_date);
      for (const movement of workout.movements) {
        if (!movement.sets.length) continue;
        const exercise = account.exercise(movement.exercise_id);
        let entry = exercises.get(exercise.id);
        if (!entry)
          exercises.set(
            exercise.id,
            (entry = { all: new Scope(), blocks: new Map(), fresh: new Map(), sessions: [], working: 0 }),
          );
        const done = movement.sets.filter((set: Row) => set.completed);
        const last = entry.sessions[entry.sessions.length - 1];
        if (done.length && last?.workout === workout) last.movements.push(movement);
        else if (done.length && entry.working < 2) entry.sessions.push({ workout, movements: [movement] });
        // Counted once the workout is done with; a second session with a working set ends the search.
        if (done.length && entry.sessions[entry.sessions.length - 1].workout === workout)
          entry.working = entry.sessions.filter((item) => item.movements.some((one) => one.sets.some((set: Row) => set.completed && !isWarmup(set)))).length;
        const scoped = (create: boolean) => {
          const scopes = [entry.all];
          for (const [map, key] of [
            [entry.fresh, start],
            [entry.blocks, block?.id],
          ] as Array<[Map<string, Scope>, string | null | undefined]>) {
            if (!key) continue;
            let scope = map.get(key);
            if (!scope && create) map.set(key, (scope = new Scope()));
            if (scope) scopes.push(scope);
          }
          return scopes;
        };
        const distances = exercise.kind === 'cardio' ? paceDistances(exercise.name) : [];
        const kind = exercise.kind === 'cardio' ? 'plain' : loadKind(exercise as LoadedExercise);
        for (const set of movement.sets) {
          if (exercise.kind === 'cardio') {
            if (set.completed && !isWarmup(set))
              for (const scope of scoped(true)) addCardio((scope.cardio ??= newBests()), set, distances);
            continue;
          }
          if (set.completed && set.reps && set.weight_kg)
            entry.all.heaviest = Math.max(entry.all.heaviest ?? 0, set.weight_kg);
          if (exercise.kind !== 'strength' || !isPrEligible(set) || !set.reps) continue;
          const counted = countedWeight(kind, set.weight_kg);
          if (counted === null) continue;
          // As logged, so help stays positive; an empty weight reads as 0.
          const logged = set.weight_kg ?? 0;
          const weight = round(logged, 4);
          const bodyweight = lookup(workout.workout_date, set.bodyweight_kg);
          const ratio = relativeStrength(logged, bodyweight);
          const factor = factors[exercise.id]?.[set.machine_photo_id] ?? 1;
          const best = (value: number | null): Best | null =>
            value === null
              ? null
              : {
                  value,
                  weight_kg: logged,
                  reps: set.reps,
                  bodyweight_kg: bodyweight,
                  workout_date: workout.workout_date,
                  machine_factor: factor,
                };
          const strength = best(strengthForSize(counted * factor, set.reps, bodyweight, kind !== 'plain'));
          const estimate = best(estimatedMax(counted * factor, set.reps));
          for (const scope of scoped(true)) {
            scope.weights.set(weight, Math.max(scope.weights.get(weight) ?? 0, set.reps));
            if (ratio !== null) scope.relative = Math.max(scope.relative ?? 0, ratio);
            if (strength && (!scope.strength || strength.value >= scope.strength.value))
              scope.strength = strength;
            if (estimate && (!scope.estimate || estimate.value >= scope.estimate.value))
              scope.estimate = estimate;
          }
        }
      }
    }
    return [...exercises].map(([exercise_id, entry]) => ({
      ...entry.all.read(),
      heaviest_weight_kg: entry.all.heaviest,
      exercise_id,
      ...latestSessions(entry.sessions),
      block_bests: [...entry.blocks].map(([block_id, scope]) => ({ ...scope.read(), block_id })),
      fresh_start_bests: [...entry.fresh].map(([start_date, scope]) => ({
        ...scope.read(),
        start_date,
      })),
    }));
  });
}

function owned(account: Account, blockId: string | null) {
  const block = blockId ? account.blocks().blocks.find((item: Row) => item.id === blockId) : null;
  if (blockId && !block) throw new Refusal(404, 'Training block was not found.');
  return (day: string) =>
    !block || (day >= block.start_date && (!block.end_date || day < block.end_date));
}

/** The Exercises list: each lift's latest estimate and its last eight weeks. */
export function libraryProgress(account: Account, blockId: string | null): Row[] {
  return account.memo(`library:${blockId}:${account.today()}`, () => {
    const factors = account.weightFactors();
    const counts = owned(account, blockId);
    const lookup = bodyweightLookup(account.db.measurements as never[]);
    const sessions = new Map<string, Array<{ day: string; id: string; value: number }>>();
    for (const workout of account.oldestFirst()) {
      if (workout.workout_date > account.today() || !counts(workout.workout_date)) continue;
      for (const movement of workout.movements) {
        const exercise = account.exercise(movement.exercise_id);
        if (exercise.kind !== 'strength') continue;
        const assisted = loadKind(exercise as LoadedExercise) === 'help';
        const working = workingSets(movement);
        if (!working.length) continue;
        let value = 0;
        for (const set of working)
          if (isPrEligible(set))
            value = Math.max(
              value,
              epley(liftedWeight(set, workout.workout_date, assisted, lookup), set.reps ?? 0) *
                (factors[movement.exercise_id]?.[set.machine_photo_id] ?? 1),
            );
        const rows = sessions.get(movement.exercise_id) ?? [];
        const same = rows.find((row) => row.id === workout.id);
        if (same) same.value = Math.max(same.value, value);
        else rows.push({ day: workout.workout_date, id: workout.id, value });
        sessions.set(movement.exercise_id, rows);
      }
    }
    return [...sessions].map(([exercise_id, points]) => {
      const last = points[points.length - 1];
      const estimated = points.filter((point) => point.value > 0);
      const start = estimated.length ? addDays(estimated[estimated.length - 1].day, -56) : last.day;
      const daily = new Map<string, number>();
      for (const point of estimated)
        if (point.day >= start)
          daily.set(point.day, Math.max(daily.get(point.day) ?? 0, round(point.value, 1)));
      const trend = [...daily]
        .sort((a, b) => (a[0] < b[0] ? -1 : 1))
        .map(([date, estimated_1rm]) => ({ date, estimated_1rm }));
      const change =
        trend.length > 1
          ? round(trend[trend.length - 1].estimated_1rm - trend[0].estimated_1rm, 1)
          : null;
      return {
        exercise_id,
        session_count: points.length,
        last_date: last.day,
        latest_estimated_1rm: round(last.value, 1) || null,
        change_kg: change,
        change_percent: change === null ? null : round((change / trend[0].estimated_1rm) * 100, 1),
        trend,
        normalised: exercise_id in factors,
      };
    });
  });
}

function progressPoint(day: string, workoutId: string, sets: Row[], lookup: Lookup, assisted: boolean): Row {
  const eligible = sets.filter(isPrEligible);
  // The best set of an assisted lift is the one with the least help.
  const height = (set: Row) => (assisted ? -(set.weight_kg ?? Infinity) : (set.weight_kg ?? 0));
  const top = (eligible.length ? eligible : sets).reduce((best, set) =>
    height(set) > height(best) || (height(set) === height(best) && (set.reps ?? 0) > (best.reps ?? 0)) ? set : best,
  );
  let relative: number | null = null;
  let bodyweight: number | null = null;
  for (const set of eligible) {
    const value = relativeStrength(liftedWeight(set, day, assisted, lookup), lookup(day, set.bodyweight_kg));
    if (value !== null && (relative === null || value > relative)) {
      relative = value;
      bodyweight = lookup(day, set.bodyweight_kg);
    }
  }
  return {
    relative_strength: relative,
    bodyweight_kg: bodyweight,
    workout_date: day,
    workout_id: workoutId,
    best_weight_kg: top.weight_kg ?? 0,
    best_reps: top.reps ?? 0,
    estimated_1rm: round(
      Math.max(0, ...eligible.map((set) => epley(liftedWeight(set, day, assisted, lookup), set.reps ?? 0))),
      1,
    ),
    volume_kg: round(sum(sets.map(setVolume)), 1),
    best_rpe: top.rpe ?? null,
  };
}

export function exerciseProgress(account: Account, id: string, blockId: string | null): Row {
  const exercise = account.db.exercises.find((item) => item.id === id);
  if (!exercise) throw new Refusal(404, 'Exercise was not found.');
  const counts = owned(account, blockId);
  const lookup = bodyweightLookup(account.db.measurements as never[]);
  const assisted = loadKind(exercise as LoadedExercise) === 'help';
  const points: Row[] = [];
  const machines: Row[] = [];
  const workouts = account
    .oldestFirst()
    .filter((row) => counts(row.workout_date));
  for (const workout of workouts) {
    const sets = workout.movements
      .filter((movement: Row) => movement.exercise_id === id)
      .flatMap(workingSets);
    if (!sets.length) continue;
    points.push(progressPoint(workout.workout_date, workout.id, sets, lookup, assisted));
    const byMachine = groupBy(sets as Row[], (set) => set.machine_photo_id ?? null);
    for (const [machine, group] of [...byMachine].sort((a, b) => ((a[0] ?? '') < (b[0] ?? '') ? -1 : 1)))
      machines.push({
        ...progressPoint(workout.workout_date, workout.id, group, lookup, assisted),
        machine_photo_id: machine,
      });
  }
  return {
    exercise,
    points,
    machine_points: machines,
    personal_best_weight_kg: points.length
      ? Math[assisted ? 'min' : 'max'](...points.map((point) => point.best_weight_kg))
      : 0,
    personal_best_estimated_1rm: Math.max(0, ...points.map((point) => point.estimated_1rm)),
  };
}

function blockStats(account: Account, block: Row, lookup: Lookup): Row {
  const today = account.today();
  const owns = (day: string) =>
    block.start_date <= day && day <= today && (!block.end_date || day < block.end_date);
  const workouts = account.oldestFirst().filter((row) => owns(row.workout_date));
  const sets = workouts
    .flatMap((row) => row.movements)
    .filter((movement: Row) => account.exercise(movement.exercise_id).kind === 'strength')
    .flatMap(workingSets);
  const records = new Set(
    allRecords(account)
      .filter((record) => record.scope === 'all_time' && owns(record.achieved_date))
      .map((record) => record.set_id),
  );
  for (const event of recordEvents(account, workouts, lookup)) records.add(event.set.id);
  return {
    block_id: block.id,
    name: block.name,
    start_date: block.start_date,
    deload: block.deload,
    workout_count: workouts.length,
    strength_workout_count: workouts.filter((row) => !account.isCardioOnly(row)).length,
    set_count: sets.length,
    volume_kg: round(sum(sets.map(setVolume)), 1),
    pr_count: records.size,
  };
}

export function blockSummary(account: Account, id: string): Row {
  const { blocks } = account.blocks();
  const block = blocks.find((item: Row) => item.id === id);
  if (!block) throw new Refusal(404, 'Training block was not found.');
  const lookup = bodyweightLookup(account.db.measurements as never[]);
  const earlier = block.deload
    ? []
    : blocks.filter((item: Row) => item.start_date < block.start_date && !item.deload);
  const previous = earlier[earlier.length - 1];
  return {
    block: blockStats(account, block, lookup),
    previous: previous ? blockStats(account, previous, lookup) : null,
  };
}

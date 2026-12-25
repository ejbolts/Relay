/** The training split and what it plans next: training_split.py. */
import type { Account } from './account';
import { addDays, daysBetween, groupBy, maxDay, Refusal, type Row } from './lib';

const typeIds = (step: Row): string[] =>
  step.workout_type_id ? [step.workout_type_id, ...(step.extra_workout_type_ids ?? [])] : [];
const LOOKBACK_DAYS = 366;
/** From this day a day's workouts can count in another order. The server stores it at its first
 * start with the rule; capture/server.py sets this one. */
const ANY_ORDER_FROM = '2026-12-01';
const MOST_WORKOUTS_IN_ANY_ORDER = 4;

const schedule = (split: Row) =>
  JSON.stringify([split.start_date, split.progression, split.steps.map((step: Row) => step.workout_type_id)]);

function savedShifts(account: Account, split: Row): Row[] {
  const saved = account.db.split_shifts;
  if (!saved || saved.schedule !== schedule(split)) return [];
  return saved.shifts.filter((shift: Row) => shift.step < split.steps.length);
}

function calendarStep(split: Row, shifts: Row[], day: string): number {
  const anchor = [...shifts].reverse().find((shift) => shift.from_date <= day);
  const size = split.steps.length;
  const step = anchor ? anchor.step + daysBetween(anchor.from_date, day) : daysBetween(split.start_date, day);
  return ((step % size) + size) % size;
}

function logged(account: Account, start: string, end: string): Array<[string, string]> {
  return account
    .oldestFirst()
    .filter((row) => !row.is_sample && row.workout_date >= start && row.workout_date <= end)
    .sort((a, b) =>
      a.workout_date + (a.start_time ?? '') + a.created_at < b.workout_date + (b.start_time ?? '') + b.created_at
        ? -1
        : 1,
    )
    .map((row) => [row.workout_date, row.workout_type_id ?? row.category]);
}

interface Progress {
  step: number;
  nextDate: string;
  /** Past days whose workout was not done, with the step the split stood on. */
  missed: Array<[day: string, step: number]>;
}

interface SplitDay {
  index: number;
  moved: number;
  done: Set<number>;
}

function replay(steps: string[][], index: number, types: string[]): SplitDay {
  const size = steps.length;
  const done = new Set<number>();
  const unfinished: string[] = [];
  let moved = 0;
  for (const type of types) {
    if (unfinished.includes(type)) {
      unfinished.splice(unfinished.indexOf(type), 1);
      continue;
    }
    const offset = steps.findIndex((_, n) => steps[(index + n) % size].includes(type));
    if (offset < 0) continue;
    const step = (index + offset) % size;
    unfinished.push(...steps[step].filter((item) => item !== type));
    done.add(step);
    moved += offset + 1;
    index = (step + 1) % size;
  }
  return { index, moved, done };
}

const everyOrder = (items: string[]): string[][] =>
  items.length < 2
    ? [items]
    : items.flatMap((item, at) => everyOrder(items.filter((_, other) => other !== at)).map((rest) => [item, ...rest]));

/** A day's workouts; in another order when theirs would name a day just done as the next. */
function doDay(steps: string[][], index: number, types: string[], anyOrder: boolean): SplitDay {
  const namesDone = (day: SplitDay) =>
    Number([...day.done].some((step) => steps[step].join() === steps[day.index].join()));
  const given = replay(steps, index, types);
  if (!anyOrder || types.length > MOST_WORKOUTS_IN_ANY_ORDER || !namesDone(given)) return given;
  return (
    everyOrder(types)
      .map((order) => replay(steps, index, order))
      .filter((day) => day.moved < given.moved)
      .sort((a, b) => namesDone(a) - namesDone(b) || a.moved - b.moved)[0] ?? given
  );
}

/** Replays logged workouts through a split that only advances when its workouts are done. */
function follow(split: Row, done: Array<[string, string]>, today: string, shifts: Row[]): Progress {
  const steps: string[][] = split.steps.map(typeIds);
  const size = steps.length;
  let index = 0;
  let rested = false;
  const missed: Progress['missed'] = [];
  const shiftOn = new Map(shifts.map((shift) => [shift.from_date, shift]));
  const byDay = groupBy(done, ([day]) => day);
  let progressed = false;
  for (let day: string = split.start_date; day <= today; day = addDays(day, 1)) {
    const reached: number[] = [];
    const shift = shiftOn.get(day);
    if (shift) reached.push((index = shift.step));
    const types = (byDay.get(day) ?? []).map(([, type]) => type);
    const did = doDay(steps, index, types, day >= ANY_ORDER_FROM);
    index = did.index;
    reached.push(...[...did.done].map((step) => (step + 1) % size));
    progressed = did.done.size > 0;
    if (reached.some((step) => !steps[step].length)) rested = false;
    if (day < today && !progressed) {
      if (!steps[index].length) index = (index + 1) % size;
      else if (rested) missed.push([day, index]);
      else rested = true;
    }
  }
  const tomorrow = shiftOn.get(addDays(today, 1));
  if (progressed && tomorrow) index = tomorrow.step;
  return { step: index, nextDate: progressed ? addDays(today, 1) : today, missed };
}

function splitProgress(account: Account, split: Row, today: string, shifts: Row[]): Progress | null {
  if (split.progression !== 'workouts') return null;
  if (today < split.start_date) return { step: 0, nextDate: split.start_date, missed: [] };
  return follow(split, logged(account, split.start_date, today), today, shifts);
}

export function splitRead(account: Account, today: string): Row | null {
  const { split } = account.db;
  if (!split) return null;
  const shifts = savedShifts(account, split);
  const progress = splitProgress(account, split, today, shifts);
  const since = addDays(today, -LOOKBACK_DAYS);
  let missed: Progress['missed'] = [];
  if (split.enabled && progress) missed = progress.missed;
  else if (split.enabled) {
    const done = new Set(logged(account, since, today).map((item) => item.join('|')));
    for (let day = maxDay(since, split.start_date); day < today; day = addDays(day, 1)) {
      const step = calendarStep(split, shifts, day);
      const planned = typeIds(split.steps[step]);
      if (planned.length && !planned.some((type) => done.has(`${day}|${type}`))) missed.push([day, step]);
    }
  }
  return {
    ...split,
    next_step: progress ? progress.step : null,
    rest_saved: false,
    next_date: progress ? progress.nextDate : null,
    missed_days: missed
      .filter(([day]) => day >= since)
      .map(([workout_date, step]) => {
        const types = typeIds(split.steps[step]);
        return { workout_date, workout_type_id: types[0], workout_type_ids: types, step };
      }),
    shift: shifts.length ? { ...shifts[shifts.length - 1], rest_saved: false } : null,
    any_order_from: progress ? ANY_ORDER_FROM : null,
  };
}

export function moveSplit(account: Account, step: number, today: string) {
  const { split } = account.db;
  if (!split?.enabled) throw new Refusal(422, 'Turn on a split first.');
  if (step >= split.steps.length) throw new Refusal(422, 'Choose a day in your split.');
  if (today < split.start_date) throw new Refusal(422, "Your split hasn't started yet.");
  const shifts = savedShifts(account, split);
  const from = splitProgress(account, split, today, shifts)?.nextDate ?? today;
  account.db.split_shifts = {
    schedule: schedule(split),
    shifts: [...shifts.filter((shift) => shift.from_date !== from), { from_date: from, step }].sort((a, b) =>
      a.from_date < b.from_date ? -1 : 1,
    ),
  };
}

/** A saved split day with its exercises written out, as the server sends them. */
export function readRoutineDay(account: Account, day: Row): Row {
  const types = new Map(account.db.workout_types.map((item) => [item.id, item]));
  return {
    ...day,
    workout_type: day.workout_type_id ? (types.get(day.workout_type_id) ?? null) : null,
    extra_workout_types: (day.extra_workout_type_ids ?? []).map((id: string) => types.get(id)).filter(Boolean),
    movements: day.movements.map((movement: Row) => ({
      ...movement,
      // Favourites belong to the exercise list, not to a plan someone else can copy.
      exercise: { ...account.exercise(movement.exercise_id), is_favorite: false },
    })),
  };
}

function splitDay(account: Account, split: Row, index: number, scheduled: string): Row {
  const types = new Map(account.db.workout_types.map((item) => [item.id, item]));
  const step = split.steps[index];
  const [type, ...extra] = typeIds(step).map((id) => types.get(id) ?? null);
  const rest = !step.workout_type_id;
  const unavailable = !rest && [type, ...extra].some((item) => !item || item.archived);
  const category = type && !type.is_custom ? type.id : 'other';
  let routineDay = null;
  if (split.routine_id && !rest && !unavailable) {
    const day = account.db.routines.find((item) => item.id === split.routine_id)?.days[index];
    if (day && day.workout_type_id === step.workout_type_id) routineDay = readRoutineDay(account, day);
  }
  return {
    category,
    session_name: unavailable ? 'Update your split' : rest ? 'Rest day' : `${type?.name} workout`,
    rotation_next: category,
    reason: unavailable
      ? 'A workout type in your split was removed. Restore it or change this day.'
      : rest
        ? `Rest day in ${split.name}.`
        : `Day ${index + 1} of your ${split.steps.length}-day ${split.name} cycle.`,
    muscle_frequency: [],
    workout_type: type ?? null,
    is_rest_day: rest,
    needs_split_update: unavailable,
    scheduled_date: scheduled,
    split_name: split.name,
    routine_day: routineDay,
    extra_workout_types: unavailable ? [] : extra,
    next_training_day: null,
  };
}

export function splitRecommendation(account: Account, today: string): Row | null {
  const { split } = account.db;
  if (!split?.enabled) return null;
  const scheduled = maxDay(today, split.start_date);
  const shifts = savedShifts(account, split);
  const progress = splitProgress(account, split, today, shifts);
  const index = progress ? progress.step : calendarStep(split, shifts, scheduled);
  const day = splitDay(account, split, index, scheduled);
  if (day.is_rest_day)
    for (let ahead = 1; ahead < split.steps.length; ahead += 1) {
      const next = (index + ahead) % split.steps.length;
      if (!split.steps[next].workout_type_id) continue;
      const following = splitDay(account, split, next, addDays(scheduled, ahead));
      if (!following.needs_split_update) day.next_training_day = following;
      break;
    }
  return day;
}

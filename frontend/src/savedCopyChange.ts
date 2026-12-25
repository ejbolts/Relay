import { captureAccountCacheScope } from './accountCacheScope';
import { offlineGeneration, readOffline, writeOffline } from './offlineStore';
import { savedExerciseChange } from './savedExercise';
import type { Exercise, TrackedWorkout } from './types';
import { DASHBOARD_CACHE_KEY, WORKOUT_CACHE_KEY } from './workoutCache';

// What the server confirms as saved goes into this device's saved copies too. Those are what a
// slow or missing connection shows, so it never shows the number from before the save, and nothing
// has to wait for the server because of it. Figures only the server works out follow with its answer.

type Item = Record<string, unknown>;
/** Can be made twice, and to an answer that already has it: the result stays the same. */
interface CopyChange {
  key: string;
  change: (copy: unknown) => unknown;
}

const isItem = (value: unknown): value is Item =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const copyOf = (path: string) => `response:/api/${path}`;

/** The reads that are a list, and what names an item in them. A save answers with that item. */
const LISTS: Record<string, string> = {
  'body-sizes': 'measurement_date',
  'body-weight-goals': 'id',
  exercises: 'id',
  routines: 'id',
  'workout-type-exercises': 'workout_type_id',
  'workout-types': 'id',
};
/** The reads that a save, below the same path, answers in full. */
const WHOLE = new Set([
  'cardio-preferences',
  'home-layout',
  'training-blocks',
  'training-preferences',
  'workout-type-colors',
]);

function list(name: string, change: (items: Item[]) => Item[]): CopyChange {
  return {
    key: copyOf(name),
    change: (copy) => (Array.isArray(copy) ? change(copy as Item[]) : copy),
  };
}

function withItem(items: Item[], item: Item, by: string): Item[] {
  return items.some((other) => other[by] === item[by])
    ? items.map((other) => (other[by] === item[by] ? item : other))
    : [...items, item];
}

function cardioSessions(change: (sessions: Item[]) => Item[]): CopyChange {
  return {
    key: copyOf('cardio'),
    change: (copy) =>
      isItem(copy) && Array.isArray(copy.sessions)
        ? { ...copy, sessions: change(copy.sessions as Item[]) }
        : copy,
  };
}

/** The saved copies that a confirmed `method` request to `url`, answered with `answer`, changes. */
export function changesFromSave(method: string, url: string, answer: unknown): CopyChange[] {
  const path = url.split('?')[0];
  const [name, id, part] = path.replace('/api/', '').split('/').map(decodeURIComponent);
  const by = LISTS[name];

  if (method === 'DELETE' && id && !part) {
    if (name === 'cardio')
      return [cardioSessions((sessions) => sessions.filter((session) => session.id !== id))];
    if (name === 'workouts')
      return [cardioSessions((items) => items.filter((item) => item.source_workout_id !== id))];
    // A removed type stays in the list, for the workouts that have it.
    if (name === 'workout-types')
      return [
        list(name, (types) =>
          types.map((type) => (type.id === id ? { ...type, archived: true } : type)),
        ),
      ];
    if (by) return [list(name, (items) => items.filter((item) => item[by] !== id))];
  }
  if (!isItem(answer)) return [];
  const whole = (key: string): CopyChange => ({ key, change: () => ({ ...answer }) });
  if (WHOLE.has(name)) return [whole(copyOf(name))];
  // Home shows the split's next day from the dashboard.
  if (name === 'training-split' || (name === 'routines' && part === 'use'))
    return [
      whole(copyOf('training-split')),
      {
        key: DASHBOARD_CACHE_KEY,
        change: (copy) => (isItem(copy) ? { ...copy, training_split: answer } : copy),
      },
    ];
  if (name === 'cardio' && 'id' in answer)
    return [
      cardioSessions((sessions) => sessions.map((item) => (item.id === answer.id ? answer : item))),
    ];
  if (part === 'machine-settings' || part === 'weight-mapping') return [whole(`response:${url}`)];
  if (!by || !(by in answer)) return [];
  if (name === 'body-weight-goals')
    // A new active goal takes the place of the one before it.
    return [
      list(name, (goals) => [
        ...(goals.some((goal) => goal.id === answer.id) ? [] : [answer]),
        ...goals.map((goal) =>
          goal.id === answer.id ? answer : answer.active ? { ...goal, active: false } : goal,
        ),
      ]),
    ];
  if (name === 'body-sizes')
    return [
      list(name, (logs) =>
        withItem(logs, answer, by).sort((a, b) => String(b[by]).localeCompare(String(a[by]))),
      ),
    ];
  // A machine's photo is not the exercise.
  if (name === 'exercises' && part === 'machine-photos') return [];
  if (name === 'exercises' && id && (!part || part === 'merge')) {
    // The workouts name their exercises, also one that was merged into this one.
    const { exercises, workouts } = savedExerciseChange(
      answer as unknown as Exercise,
      part ? id : undefined,
    );
    return [
      list(name, (items) => exercises(items as unknown as Exercise[]) as unknown as Item[]),
      {
        key: WORKOUT_CACHE_KEY,
        change: (copy) =>
          isItem(copy) && Array.isArray(copy.workouts)
            ? { ...copy, workouts: workouts(copy.workouts as TrackedWorkout[]) }
            : copy,
      },
    ];
  }
  return [list(name, (items) => withItem(items, answer, by))];
}

/** The latest changes, for answers asked for before them that are still on their way. */
const made: (CopyChange & { owner: string; generation: number; at: number })[] = [];
const MADE_LIMIT = 50;
let changing: Promise<void> = Promise.resolve();

/** Puts a save the server just confirmed into the signed-in account's saved copies. */
export function keepSave(method: string, url: string, answer: unknown): void {
  const scope = captureAccountCacheScope();
  const { owner } = scope;
  if (!owner) return;
  const at = Date.now();
  for (const { key, change } of changesFromSave(method, url, answer)) {
    made.push({ key, change, owner, generation: offlineGeneration(), at });
    if (made.length > MADE_LIMIT) made.shift();
    // One after the other, so that two changes to one copy both stay in it. It loses its label:
    // the next read asks for the server's own answer.
    changing = changing
      .then(async () => {
        const copy = await readOffline(key, owner);
        if (!copy) return;
        await writeOffline(key, change(copy.value), owner, scope.isCurrent, false, null, at);
      })
      // A copy that cannot be changed stays as it is, and later saves still go into theirs.
      .catch(() => undefined);
  }
}

/** `answer`, which the server was asked for at `askedAt`, with what was saved here since. */
export function withSavesSince<T>(key: string, owner: string, askedAt: number, answer: T): T {
  const now = Date.now();
  const generation = offlineGeneration();
  return made
    .filter((item) => item.key === key && item.owner === owner && item.generation === generation)
    .filter(({ at }) => askedAt <= at && at <= now)
    .reduce((value, { change }) => change(value) as T, answer);
}

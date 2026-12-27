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
  if (name === 'training-split' || (name === 'routines' && part === 'use')) {
    const { recommendation, ...split } = answer;
    const saved = { key: copyOf('training-split'), change: () => ({ ...split }) };
    // Home's copy only follows a move, which comes with the day it names there: Skip needs both
    // alike.
    if (!recommendation) return [saved];
    const home = (copy: unknown) =>
      isItem(copy) ? { ...copy, training_split: split, recommendation } : copy;
    return [saved, { key: DASHBOARD_CACHE_KEY, change: home }];
  }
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

/** The latest changes in the order they were sent, for answers asked for before them. */
const made: (CopyChange & { owner: string; generation: number; sentAt: number; at: number })[] = [];
const MADE_LIMIT = 50;
let changing: Promise<void> = Promise.resolve();

/** Puts a save the server just confirmed into the signed-in account's saved copies. */
export function keepSave(method: string, url: string, answer: unknown, sentAt: number): void {
  const scope = captureAccountCacheScope();
  const { owner } = scope;
  if (!owner) return;
  const at = Date.now();
  for (const { key, change } of changesFromSave(method, url, answer)) {
    // Two quick saves can be answered in the other order: the one sent last stays on top.
    const later = made.findIndex((item) => item.sentAt > sentAt);
    const save = { key, change, owner, generation: offlineGeneration(), sentAt, at };
    made.splice(later < 0 ? made.length : later, 0, save);
    if (made.length > MADE_LIMIT) made.shift();
    // One after the other, so that two changes to one copy both stay in it. It keeps its age, so an
    // answer asked for after it still replaces it, and loses its label: the next read asks for the
    // server's own answer.
    changing = changing
      .then(async () => {
        const copy = await readOffline(key, owner);
        if (!copy) return;
        const askedAt = Math.min(copy.savedAt, at);
        const value = withSavesSince(key, owner, askedAt, copy.value);
        await writeOffline(key, value, owner, scope.isCurrent, false, null, askedAt);
      })
      // A copy that cannot be changed stays as it is, and later saves still go into theirs.
      .catch(() => undefined);
  }
}

/** `answer`, which the server was asked for at `askedAt`, with what was saved here since. */
export function withSavesSince<T>(key: string, owner: string, askedAt: number, answer: T): T {
  const now = Date.now();
  const generation = offlineGeneration();
  const saves = made.filter(
    (item) =>
      item.key === key && item.owner === owner && item.generation === generation && item.at <= now,
  );
  // With the ones sent after the first of them, so that a late answer never undoes a newer save.
  const first = saves.findIndex(({ at }) => askedAt <= at);
  return first < 0
    ? answer
    : saves.slice(first).reduce((value, { change }) => change(value) as T, answer);
}

import { expect, it } from 'vitest';
import {
  ActiveWorkoutSynchronizer,
  draftSignature,
  type FinishFields,
  type SharedWorkoutSnapshot,
} from './activeWorkoutSynchronizer';
import { finishedAndSaved, SharedWorkoutServer } from './sharedWorkoutTestServer';
import type { Exercise, TrackedWorkout, WorkoutInput } from './types';
import { reviewedFinishedWorkout } from './finishedWorkoutSend';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import { noteUnansweredDraftSave, ownLostSaveRevision } from './unansweredDraftSaves';
import {
  savedWorkoutMatchesOldDraft,
  type ActiveWorkoutDraft,
  type DraftStorage,
} from './workoutDraft';

// Generated sequences on one to three devices: they start workouts, log, edit, remove, undo,
// discard and finish while answers and saves get lost and the app closes. Whatever happens, nothing
// typed on any device is gone without a question, and what was removed or discarded on purpose
// never comes back without one.

type Movement = ActiveWorkoutDraft['movements'][number];
type Rows = Movement[];

const START = Date.UTC(2026, 11, 24, 9);

/** Some sets hold only partial reps, and every one a time, so that a cardio exercise counts it. */
const set = (key: string, reps: number) =>
  ({
    ...{ key, weight_kg: 60, duration_seconds: 60, completed: true },
    ...(reps % 5 ? { reps } : { reps: null, partial_reps: reps }),
  }) as Movement['sets'][number];
/** Some exercises are cardio, which a finished workout names itself after. */
const exerciseOf = (id: string) =>
  ({
    ...{ id, name: id, category: 'lower' },
    kind: id === 'press' || /[05]$/.test(id) ? 'cardio' : 'strength',
  }) as Exercise;
const exercise = (key: string, sets: Movement['sets']): Movement => ({
  key,
  exerciseId: key,
  notes: '',
  machinePhotoIds: [],
  supersetKey: null,
  isComplete: false,
  sets,
});

const LINKS = ['ok', 'ok', 'lost', 'lost', 'unsent', 'offline'] as const;

function randomFrom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  return {
    chance: (share: number) => next() < share,
    pick: <T>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
  };
}

const keysOf = (rows: Rows) =>
  rows.flatMap((row) => [row.key, ...row.sets.map((item) => item.key)]);

/** What people did, to compare the outcome with. */
class Ledger {
  /** Every value a device gave a field (`<set or exercise key> <field>`), its last one kept. */
  values = new Map<string, Map<number, unknown>>();
  /** Which devices removed a set or exercise, and whether they still want it gone. */
  removed = new Map<string, Map<number, boolean>>();
  /** Every exercise and set, with its workout. */
  typed = new Map<string, string>();
  /** How each workout ended: what was finished, or what those who discarded it saw. */
  ended = new Map<string, { rows: Rows; finished: boolean; unchecked: boolean }>();
  workouts = new Set<string>();
  /** What each device had on screen when it finished or discarded a workout. */
  given: Rows[] = [];
  /**
   * Known gap: a device notes the unanswered saves of one workout, so it forgets one it discarded
   * when it starts the next before that discard got through.
   */
  forgotten = new Set<string>();

  type(rows: Rows, workout: string) {
    this.workouts.add(workout);
    for (const key of keysOf(rows)) this.typed.set(key, workout);
  }

  value(field: string, device: number, value: unknown) {
    this.values.set(field, (this.values.get(field) ?? new Map()).set(device, value));
  }
  remove(keys: string[], device: number, gone: boolean) {
    for (const key of keys)
      this.removed.set(key, (this.removed.get(key) ?? new Map()).set(device, gone));
  }

  end(workout: string, rows: Rows, finished: boolean, unnamed = false) {
    const before = this.ended.get(workout);
    this.given.push(rows);
    this.ended.set(workout, {
      rows: finished || !before ? rows : before.finished ? before.rows : [...before.rows, ...rows],
      finished: finished || Boolean(before?.finished),
      // What the one who discarded it gave up may be missing from what the other finished.
      // Known gap: finished before any save of it was answered, it names no revision, and an
      // older server doesn't see that another device changed it meanwhile.
      unchecked: unnamed || Boolean(before && (before.unchecked || before.finished !== finished)),
    });
  }

  /** Typed sets which nobody removed or discarded and which are in none of `shown`. */
  missing(shown: Rows[]): string[] {
    const present = new Set(shown.flatMap(keysOf));
    return [...this.typed.keys()].filter((key) => !present.has(key) && !this.removed.has(key));
  }

  /** What is wrong when every device ended up with the workout `live`. */
  faults(live: ActiveWorkoutDraft | null): string[] {
    return [...this.workouts].flatMap((workout) => {
      const isLive = live?.clientSessionId === workout;
      const end = this.ended.get(workout);
      if (!end) return isLive ? this.wrong(live.movements, workout) : [`${workout} is gone`];
      if (isLive) return this.forgotten.has(workout) ? [] : [`${workout} came back`];
      if (end.unchecked) return [];
      if (end.finished) return this.wrong(end.rows, workout);
      const seen = keysOf(end.rows);
      return [...this.typed]
        .filter(([key, its]) => its === workout && !seen.includes(key) && !this.removed.has(key))
        .map(([key]) => `${key} was discarded unseen`);
    });
  }

  private wrong(rows: Rows, workout: string): string[] {
    const present = new Set(keysOf(rows));
    const faults: string[] = [];
    for (const [key, its] of this.typed) {
      if (its !== workout) continue;
      const removals = [...(this.removed.get(key)?.values() ?? [])];
      if (!present.has(key) && !removals.includes(true)) faults.push(`${key} is gone`);
      // Someone else who undid their own removal wanted it back.
      if (present.has(key) && removals.length && !removals.includes(false))
        faults.push(`${key} came back`);
    }
    for (const row of rows) {
      const fields: [string, unknown][] = [
        [`${row.key} exerciseId`, row.exerciseId],
        [`${row.key} supersetKey`, row.supersetKey],
        [`${row.key} machine`, row.machinePhotoIds[0]],
        ...row.sets.map((item): [string, unknown] => [`${item.key} reps`, item.reps]),
      ];
      for (const [field, value] of fields) {
        const wanted = [...(this.values.get(field)?.values() ?? [])];
        // A removed one comes back as the device that undid its own removal had it.
        if (this.removed.has(field.split(' ')[0])) continue;
        if (wanted.length && !wanted.includes(value))
          faults.push(`${field} is ${String(value)}, not ${wanted.join(' or ')}`);
      }
    }
    const orders = [...(this.values.get(`${workout} order`)?.values() ?? [])] as string[][];
    if (orders.length === 1) {
      // One that was removed comes back where the device that undid it had it.
      const kept = orders[0].filter((key) => present.has(key) && !this.removed.has(key));
      const now = rows.map((row) => row.key).filter((key) => kept.includes(key));
      if (now.join() !== kept.join()) faults.push(`order is ${now.join()}, not ${kept.join()}`);
    }
    return faults;
  }
}

async function run(seed: number, older: boolean) {
  const { chance, pick } = randomFrom(seed);
  let count = 100;
  const unique = (prefix: string) => `${prefix}${++count}`;
  let clock = START;
  const workoutOf = (movements: Rows): ActiveWorkoutDraft => ({
    version: 1,
    clientSessionId: unique('workout '),
    startedAt: START,
    updatedAt: clock,
    lastActiveAt: clock,
    name: 'Legs',
    workoutDate: '2026-12-24',
    category: 'lower',
    notes: '',
    movements,
  });
  const ledger = new Ledger();
  const server = new SharedWorkoutServer({ revision: 0, draft: null }, older);
  if (chance(0.6)) {
    const first = workoutOf([
      exercise('squat', [set('squat-1', 8), set('squat-2', 8)]),
      exercise('curl', [set('curl-1', 12)]),
      exercise('press', [set('press-1', 5)]),
    ]);
    ledger.type(first.movements, first.clientSessionId!);
    const save = { device: 'setup', number: 1 };
    await server.put({ revision: 0, base: null, draft: first, save });
  }
  const agreed = await server.read();
  /** Finished workouts as the app lists them. */
  const saved = new Map<string, TrackedWorkout>();
  const faults: string[] = [];
  const save = (draft: ActiveWorkoutDraft) => {
    const workout = finishedAndSaved(draft, exerciseOf)!;
    saved.set(draft.clientSessionId!, workout);
    if (!savedWorkoutMatchesOldDraft(draft, workout))
      faults.push(`${draft.clientSessionId} stays although it is saved as it is`);
  };
  const log: string[] = [];

  const devices = Array.from({ length: pick([1, 1, 2, 2, 2, 3]) }, (_, id) => {
    const items = new Map<string, string>();
    const storage: DraftStorage = {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
      removeItem: (key) => void items.delete(key),
    };
    const box = {
      id,
      local: structuredClone(agreed.draft),
      base: structuredClone(agreed) as SharedWorkoutSnapshot,
      link: 'ok' as 'ok' | 'lost' | 'unsent' | 'offline',
      notes: () => noteUnansweredDraftSave('me', undefined, storage),
      discarded: null as string | null,
      undo: [] as { keys: string[]; back: (rows: Rows) => void }[],
      /** Finished here and not yet sent. */
      queue: [] as { workout: string; fields: FinishFields; draft: ActiveWorkoutDraft }[],
      open: () =>
        new ActiveWorkoutSynchronizer(
          {
            read: async () => {
              if (box.link === 'offline') throw new TypeError('Failed to fetch');
              return await server.read();
            },
            put: async (change) => {
              if (box.link === 'offline' || box.link === 'unsent')
                throw new TypeError('Failed to fetch');
              const answer = await server.put(change);
              if (box.link === 'lost') throw new TypeError('Request timed out');
              return answer;
            },
            local: () => box.local,
            apply: (draft) => {
              box.local = draft;
              return true;
            },
            saveBase: (base) => {
              box.base = structuredClone(base);
            },
            savedBase: () => structuredClone(box.base),
            queued: (workout) => box.queue.some((item) => item.workout === workout),
            changed: () => undefined,
            connectionFailure: () => true,
            newId: () => unique(`device ${id} start `),
            unanswered: (put) => noteUnansweredDraftSave('me', put, storage),
          },
          structuredClone(box.base),
        ),
      sync: null as unknown as ActiveWorkoutSynchronizer,
      /** The app open in a second tab, which shares everything stored. */
      tab: null as ActiveWorkoutSynchronizer | null,
    };
    box.sync = box.open();
    if (chance(0.25)) box.tab = box.open();
    return box;
  });

  /** One thing a person does on a device's screen. */
  function act({ id, undo, local }: (typeof devices)[number], rows: Rows): string | null {
    const workout = local!.clientSessionId!;
    const row = pick(rows);
    const all = rows.flatMap((item) => item.sets);
    const change = <T>(
      field: string,
      before: T,
      fresh: T,
      write: (now: Rows, value: T) => void,
    ) => {
      write(rows, fresh);
      ledger.value(field, id, fresh);
      // Undo is the same field put back.
      undo.push({
        keys: [],
        back: (now) => {
          write(now, before);
          ledger.value(field, id, before);
        },
      });
    };
    const actions = ['set', 'exercise', 'edit', 'machine', 'remove', 'delete', 'swap', 'superset'];
    switch (pick([...actions, 'order'])) {
      case 'set': {
        if (!row) return null;
        const key = unique(`${row.key}-`);
        row.sets.push(set(key, count));
        ledger.typed.set(key, workout);
        return `logs ${key}`;
      }
      case 'exercise': {
        const key = unique('added');
        rows.push(exercise(key, [set(`${key}-1`, count)]));
        ledger.type(rows.slice(-1), workout);
        return `adds ${key}`;
      }
      case 'edit': {
        if (!all.length) return null;
        const { key, reps } = pick(all);
        const write = (now: Rows, value: number | null | undefined) => {
          const item = now.flatMap((entry) => entry.sets).find((e) => e.key === key);
          if (item) item.reps = value as number;
        };
        change(`${key} reps`, reps, ++count, write);
        return `edits ${key} to ${count}`;
      }
      case 'machine': {
        if (!row) return null;
        const write = (now: Rows, value: string | undefined) => {
          const item = now.find((entry) => entry.key === row.key);
          if (!item) return;
          item.machinePhotoIds = value ? [value] : [];
          item.machineSettings = value ? [{ name: 'Seat', value }] : [];
        };
        change(`${row.key} machine`, row.machinePhotoIds[0], unique('machine '), write);
        return `records ${row.machinePhotoIds[0]} for ${row.key}`;
      }
      case 'remove': {
        if (!row) return null;
        const index = rows.indexOf(row);
        const keys = keysOf([row]);
        rows.splice(index, 1);
        ledger.remove(keys, id, true);
        undo.push({ keys, back: (now) => void now.splice(index, 0, structuredClone(row)) });
        return `removes ${row.key}`;
      }
      case 'delete': {
        // The app keeps an exercise's only set.
        if (!row || row.sets.length < 2) return null;
        const item = pick(row.sets);
        const index = row.sets.indexOf(item);
        row.sets.splice(index, 1);
        ledger.remove([item.key], id, true);
        undo.push({
          keys: [item.key],
          back: (now) =>
            void now.find((entry) => entry.key === row.key)?.sets.splice(index, 0, { ...item }),
        });
        return `deletes ${item.key}`;
      }
      case 'swap': {
        if (!row) return null;
        const write = (now: Rows, value: string) => {
          const item = now.find((entry) => entry.key === row.key);
          if (item) item.exerciseId = value;
        };
        change(`${row.key} exerciseId`, row.exerciseId, unique('id '), write);
        return `swaps ${row.key}`;
      }
      case 'superset': {
        const partner = rows[rows.indexOf(row!) + 1];
        if (!partner) return null;
        const name = unique('superset ');
        const before = [row, partner].map(({ key, supersetKey }) => ({ key, supersetKey }));
        const write = (now: Rows, value: (at: number) => string | null) =>
          before.forEach(({ key }, at) => {
            const item = now.find((entry) => entry.key === key);
            if (item) item.supersetKey = value(at);
            ledger.value(`${key} supersetKey`, id, value(at));
          });
        write(rows, () => name);
        undo.push({ keys: [], back: (now) => write(now, (at) => before[at].supersetKey) });
        return `makes ${name} of ${before.map(({ key }) => key).join()}`;
      }
      default: {
        if (rows.length < 2) return null;
        const before = rows.map((item) => item.key);
        rows.push(rows.shift()!);
        ledger.value(`${workout} order`, id, before.slice(1).concat(before[0]));
        undo.push({
          keys: [],
          back: (now) => {
            now.sort((a, b) => before.indexOf(a.key) - before.indexOf(b.key));
            ledger.value(
              `${workout} order`,
              id,
              now.map((item) => item.key),
            );
          },
        });
        return 'moves the first exercise last';
      }
    }
  }

  /** Sends what was finished; a refused one waits for a review, which is a question too. */
  let review: ActiveWorkoutDraft | null = null;
  async function sync(device: (typeof devices)[number]) {
    if (device.link === 'ok')
      for (const item of [...device.queue]) {
        const send = (fields: FinishFields) =>
          server.finish(item.workout, fields, item.draft.movements);
        // Refused because of this device's own save that lost its answer: sent again against it.
        const own = async () => {
          const refused = {
            pendingSave: { userId: 'me', payload: item.fields },
          } as FinishedWorkout;
          const revision = ownLostSaveRevision(refused, device.notes(), await server.read());
          return revision !== null && { active_workout_revision: revision };
        };
        if ((await send(item.fields)) || (await send({ ...item.fields, ...(await own()) }))) {
          if (!saved.has(item.workout)) save(item.draft);
          // The server announces the end before its answer empties the queue.
          await device.sync.sync();
          device.queue = device.queue.filter((other) => other !== item);
        } else review = item.draft;
      }
    // The list of saved workouts can arrive before or after the live one.
    if (chance(0.5)) clearSaved(device);
    await device.sync.sync();
    await device.tab?.sync();
    if (!clearSaved(device)) return;
    await device.sync.sync();
    await device.tab?.sync();
  }
  /** What the app does beside the sync: a draft that is only the leftover of a saved one goes. */
  function clearSaved(device: (typeof devices)[number]): boolean {
    const { local, link } = device;
    if (!local || link === 'offline') return false;
    if (![...saved.values()].some((item) => savedWorkoutMatchesOldDraft(local, item))) return false;
    device.local = null;
    device.undo.length = 0;
    return true;
  }
  const asksOn = ({ sync: one, tab }: (typeof devices)[number]) =>
    [one, tab].some((app) => app?.status === 'conflict');
  const asked = () => review !== null || devices.some(asksOn);

  /** Whether everything typed is still somewhere at a question, and what is chosen is kept. */
  async function answer(): Promise<string[]> {
    const { draft } = await server.read();
    const shown = [
      draft,
      ...devices.flatMap(({ local, queue }) => [local, ...queue.map((q) => q.draft)]),
    ];
    const faults = ledger
      .missing([...shown.map((item) => item?.movements ?? []), ...ledger.given])
      .map((key) => `${key} is nowhere at the question`);
    for (const device of devices) device.link = 'ok';
    const finisher = devices.find(({ queue }) => queue.some((item) => item.draft === review));
    if (review && finisher && !finisher.local) {
      // Reopened for a review: as it was finished, unless the sync merges or asks.
      finisher.queue = finisher.queue.filter((item) => item.draft !== review);
      const payload = { duration_minutes: 45 } as WorkoutInput;
      const pendingSave = { userId: 'me', workoutId: null, finishedAt: clock, payload };
      finisher.local = reviewedFinishedWorkout({ ...review, pendingSave }, clock);
      const reviewed = review.clientSessionId!;
      review = null;
      const wanted = keysOf(finisher.local.movements).filter((key) => !ledger.removed.has(key));
      await sync(finisher);
      // Gone only when it turned out to be saved as it is.
      const rows = finisher.local?.movements ?? ledger.ended.get(reviewed)?.rows ?? [];
      const kept = keysOf(rows);
      faults.push(
        ...wanted.filter((key) => !kept.includes(key)).map((key) => `${key} left the review`),
      );
    }
    const device = devices.find((item) => asksOn(item) && item.local);
    if (!device) return faults;
    // The question shows what the other devices did meanwhile.
    await sync(device);
    if (!asksOn(device) || !device.local) return faults;
    const mine = keysOf(device.local.movements);
    const [first, second] = chance(0.5) ? [device.sync, device.tab] : [device.tab, device.sync];
    await (first?.status === 'conflict' ? first : second)!.resolve(true);
    await sync(device);
    if (asksOn(device)) faults.push('asks again after the choice');
    if (keysOf(device.local?.movements ?? []).join() !== mine.join())
      faults.push(`keeps ${keysOf(device.local?.movements ?? []).join()}, not ${mine.join()}`);
    return faults;
  }
  for (let step = 0; step < 12 && !asked(); step += 1) {
    const device = pick(devices);
    if (chance(0.15)) {
      device.sync = device.open();
      if (device.tab) device.tab = device.open();
      device.undo.length = 0;
      log.push(`${device.id} reopens`);
    }
    if (!device.local && chance(0.5)) {
      if (device.discarded && device.sync.status !== 'synced')
        ledger.forgotten.add(device.discarded);
      const key = unique('added');
      device.local = workoutOf([exercise(key, [set(`${key}-1`, count)])]);
      ledger.type(device.local.movements, device.local.clientSessionId!);
      log.push(`${device.id} starts ${device.local.clientSessionId}`);
    } else if (device.local && chance(0.15)) {
      const { clientSessionId: workout, movements: rows } = device.local;
      // The app finishes no workout without a set.
      const finished = chance(0.5) && rows.length > 0;
      let unnamed = false;
      if (finished) {
        device.link = pick(LINKS);
        try {
          const fields = await device.sync.finishFields();
          unnamed = older && fields.active_workout_revision === undefined;
          device.queue.push({ workout: workout!, fields, draft: device.local });
        } catch {
          log.push(`${device.id} can't finish: ${device.link}`);
          continue;
        }
      }
      ledger.end(workout!, rows, finished, unnamed);
      device.local = null;
      device.discarded = finished ? null : workout!;
      device.undo.length = 0;
      log.push(`${device.id} ${finished ? 'finishes' : 'discards'} ${workout}`);
    } else if (chance(0.8) && device.local) {
      device.local = structuredClone(device.local);
      const rows = device.local.movements;
      const last = device.undo.at(-1);
      let what: string | null;
      // Undo counts while what it brings back is still away.
      if (last && chance(0.5)) {
        device.undo.pop();
        const present = keysOf(rows);
        const parent = last.keys.length === 1 && !present.includes(last.keys[0].split('-')[0]);
        if (last.keys.some((key) => present.includes(key)) || parent) what = null;
        else {
          last.back(rows);
          ledger.remove(last.keys, device.id, false);
          what = `undoes (${last.keys.join() || 'change'})`;
        }
      } else what = act(device, rows);
      if (what) device.local.updatedAt = device.local.lastActiveAt = clock += 1000;
      if (what) log.push(`${device.id} ${what}`);
    }
    if (chance(0.7)) {
      device.link = pick(LINKS);
      const mine = device.local;
      await sync(device);
      log.push(`${device.id} syncs: ${device.link}, ${device.sync.status}`);
      if (device.sync.status !== 'synced' && device.local)
        expect(draftSignature(device.local)).toBe(draftSignature(mine));
    }
  }
  for (const device of devices) device.link = 'ok';
  for (let round = 0; round < 4 && !asked(); round += 1)
    for (const device of devices) await sync(device);
  if (asked()) return { asked: true, faults: faults.concat(older ? [] : await answer()), log };

  const { draft } = await server.read();
  faults.push(...ledger.faults(draft));
  for (const device of devices)
    if (JSON.stringify(device.local?.movements) !== JSON.stringify(draft?.movements))
      faults.push(`device ${device.id} shows another workout`);
  // Without a question, no set is in two workouts.
  const kept = [...ledger.ended.values()]
    .filter((end) => end.finished)
    .flatMap((end) => keysOf(end.rows));
  const all = kept.concat(keysOf(draft?.movements ?? []));
  if (new Set(all).size !== all.length) faults.push('a set is in two workouts');
  return { asked: false, faults, log };
}

// Enough to meet every known fault many times over. For a long local run of others:
// VITE_SEQUENCES=6000 npx vitest run src/activeWorkoutSequences.test.ts --testTimeout=120000
const RUNS = Number(import.meta.env.VITE_SEQUENCES) || 200;

it.each([false, true])(
  'loses nothing typed and brings nothing removed back in generated sequences (older server: %s)',
  async (older) => {
    let settled = 0;
    for (let seed = 1; seed <= RUNS; seed += 1) {
      const { asked, faults, log } = await run(seed, older);
      expect(faults, `sequence ${seed}:\n${log.join('\n')}`).toEqual([]);
      if (!asked) settled += 1;
    }
    // Asking is no way out: with this many lost answers and ended workouts, over a third of the
    // sequences still settle without a question.
    expect(settled / RUNS).toBeGreaterThan(older ? 0.2 : 0.25);
  },
);

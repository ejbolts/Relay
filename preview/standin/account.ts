/** One member: their captured training plus everything changed since in this browser. */
import { oldestFirst } from '../../frontend/src/workoutOrder';
import * as clock from './clock';
import { byText, clone, groupBy, minDay, type Row } from './lib';
import { stored } from './storage';

interface Packed {
  defaults: Row;
  rows: Row[];
}

export interface Bundle {
  me: Row;
  last_active_at: string | null;
  db: Row;
}

export interface Db {
  workouts: Row[];
  exercises: Row[];
  measurements: Row[];
  cardio: Row[];
  goals: Row[];
  body_sizes: Row[];
  preferences: Row;
  cardio_preferences: Row;
  workout_types: Row[];
  workout_type_exercises: Row[];
  blocks: Row;
  split: Row | null;
  split_shifts: Row | null;
  routines: Row[];
  machine_photos: Row[];
  machine_settings: Row;
  weight_mappings: Row;
  home_layout: Row;
  app_notices: Row;
  tips: Row;
  auto_save: Row;
  active_workout: Row;
  sharing: Row;
  borders: Row;
  badges: Row;
  unlocks: Row;
  awards: Row;
  /** The first day of the week borders count by, once it was fixed. */
  awards_week_start: string | null;
  /** Awards from before this day are not celebrated: profile_unlocks.py. */
  celebrations_since: string;
  lifts: string[];
}

const unpack = ({ defaults, rows }: Packed): Row[] => rows.map((row) => ({ ...clone(defaults), ...row }));

/** Ids for sets and exercises inside a workout, made from its own. */
const innerId = (workout: string, movement: number, set = 0) =>
  `${workout.slice(0, 24)}${(movement * 1000 + set).toString(16).padStart(12, '0')}`;

export function numberWorkout(workout: Row): Row {
  workout.movements.forEach((movement: Row, index: number) => {
    movement.id = innerId(workout.id, index + 1);
    movement.order_index = index;
    movement.sets.forEach((set: Row, order: number) => {
      set.id = innerId(workout.id, index + 1, order + 1);
      set.order_index = order;
    });
  });
  return workout;
}

function unpackHistory(history: { workouts: Packed; movements: Packed; sets: Packed }): Row[] {
  const sets = unpack(history.sets);
  const movements = unpack(history.movements);
  let nextSet = 0;
  let nextMovement = 0;
  return unpack(history.workouts).map((workout) => {
    workout.movements = movements
      .slice(nextMovement, (nextMovement += workout.movements))
      .map((movement) => ({ ...movement, sets: sets.slice(nextSet, (nextSet += movement.sets)) }));
    return numberWorkout(workout);
  });
}

export interface Write {
  /** When, in the preview's time. */
  t: number;
  m: string;
  p: string;
  b: unknown;
  /** The ids it made, so applying it again makes the same ones. */
  i: string[];
}

const LOG_KEY = (id: string) => `relay-preview:log:${id}`;
const DRAFT_KEY = (id: string) => `relay-preview:draft:${id}`;

export class Account {
  readonly me: Row;
  readonly db: Db;
  /** The fields of new rows, empty, so later API fields are never missing. */
  readonly shapes: { cardio: Row; workout: Row; movement: Row; set: Row; recommendation: Row };
  readonly lastActiveAt: string | null;
  /** Whether the awards must be worked out again rather than read as captured. */
  changed = false;
  /** Changes with every training write, as the server's cache revision does. */
  revision = '';
  private log: Write[] = [];
  private cache = new Map<string, unknown>();
  private made: string[] = [];
  private reuse: string[] | null = null;

  constructor(
    readonly key: string,
    bundle: Bundle,
    { catalogue, shapes }: Row,
  ) {
    const { history, cardio, measurements, exercises, blocks, ...rest } = clone(bundle.db);
    this.me = clone(bundle.me);
    this.lastActiveAt = bundle.last_active_at;
    this.shapes = {
      cardio: shapes.cardio,
      workout: shapes.workouts,
      movement: shapes.movements,
      set: shapes.sets,
      recommendation: {
        workout_type: null,
        is_rest_day: false,
        needs_split_update: false,
        scheduled_date: null,
        split_name: null,
        routine_day: null,
        next_training_day: null,
        extra_workout_types: [],
      },
    };
    const known = new Map<string, Row>(catalogue.map((item: Row) => [item.name, item]));
    this.db = {
      ...rest,
      workouts: unpackHistory(history),
      cardio: unpack(cardio),
      measurements: unpack(measurements),
      exercises: exercises.map((item: Row) => ({ ...clone(known.get(item.name) ?? {}), ...item })),
      blocks: {
        blocks: blocks.blocks.map(({ end_date: _, workout_count: __, strength_workout_count: ___, ...block }: Row) => block),
        fresh_starts: blocks.fresh_starts,
        body_fresh_starts: blocks.body_fresh_starts,
      },
      split: rest.split && {
        name: rest.split.name,
        enabled: rest.split.enabled,
        start_date: rest.split.start_date,
        progression: rest.split.progression,
        steps: rest.split.steps,
        routine_id: rest.split.routine_id,
      },
      split_shifts: null,
      weight_mappings: {},
      awards: { met: {}, lost: [], pins: null, seen: [], runs: {} },
      lifts: [],
    } as unknown as Db;
    this.touch();
  }

  get id(): string {
    return this.me.id;
  }

  /** Forgets everything worked out from the data. */
  touch() {
    this.cache.clear();
    this.revise();
  }

  /** A new revision with what is worked out so far kept, apart from the named answers. */
  revise(...stale: string[]) {
    for (const key of stale) this.cache.delete(key);
    this.revision = `${this.key}-${this.log.length}-${Math.round(clock.now() / 1000)}`;
  }

  memo<T>(key: string, make: () => T): T {
    if (!this.cache.has(key)) this.cache.set(key, make());
    return this.cache.get(key) as T;
  }

  today = clock.today;
  timestamp = clock.timestamp;

  newId(): string {
    const id = this.reuse?.shift() ?? makeId();
    this.made.push(id);
    return id;
  }

  /** Runs a write and remembers it, so a reload applies it again. */
  record<T>(method: string, path: string, body: unknown, run: () => T): T {
    this.made = [];
    const time = clock.now();
    const answer = run();
    if (answer === undefined) return answer;
    this.log.push({ t: time, m: method, p: path, b: body ?? null, i: this.made });
    stored.set(LOG_KEY(this.id), JSON.stringify(this.log));
    clock.leave();
    this.revise();
    return answer;
  }

  /** Whether saved writes are applied again: they were accepted when they were made. */
  get replaying() {
    return this.reuse !== null;
  }

  /** Applies the saved writes to the captured data. */
  replay(apply: (write: Write) => void) {
    for (const write of stored.read<Write[]>(LOG_KEY(this.id), [])) {
      this.reuse = [...write.i];
      try {
        clock.at(write.t, () => apply(write));
        this.log.push(write);
      } catch (error) {
        // A write the current app no longer makes: leave it out rather than fail to open.
        console.warn('Preview: a saved change could not be applied again.', write.m, write.p, error);
      }
      this.reuse = null;
      this.touch();
    }
    this.db.active_workout = stored.read(DRAFT_KEY(this.id), this.db.active_workout);
    this.touch();
  }

  /** The workout in progress is saved every few seconds, so only its latest state is kept. */
  saveDraft(state: Row) {
    this.db.active_workout = state;
    if (this.replaying) return;
    stored.set(DRAFT_KEY(this.id), JSON.stringify(state));
    clock.leave();
  }

  exercise(id: string): Row {
    const found = this.memo('exercises', () => {
      const all = new Map(this.db.exercises.map((item) => [item.id, item]));
      for (const item of this.db.exercises)
        for (const old of item.merged_from_ids ?? []) all.set(old, item);
      return all;
    });
    return found.get(id) ?? { id, name: 'Exercise', kind: 'strength', category: 'other', muscle_contributions: [] };
  }

  /** In the order they were saved, in which records, borders and badges are earned. */
  savedFirst(): Row[] {
    return this.memo('saved', () =>
      [...this.db.workouts].sort(
        (a, b) => byText(a.workout_date, b.workout_date) || byText(a.created_at, b.created_at) || byText(a.id, b.id),
      ),
    );
  }

  /** In the order they were done: workout_order.py. */
  oldestFirst(): Row[] {
    return this.memo('oldest', () => oldestFirst(this.db.workouts as never[]) as Row[]);
  }

  newestFirst(): Row[] {
    return this.memo('newest', () => [...this.oldestFirst()].reverse());
  }

  isCardioOnly(workout: Row): boolean {
    return (
      workout.movements.length > 0 &&
      workout.movements.every((movement: Row) => this.exercise(movement.exercise_id).kind === 'cardio')
    );
  }

  blocks(): Row {
    return this.memo('blocks', () => {
      const saved = [...this.db.blocks.blocks].sort((a, b) => byText(a.start_date, b.start_date));
      const days = this.db.workouts.map((row) => row.workout_date as string);
      const strength = this.db.workouts.filter((row) => !this.isCardioOnly(row)).map((row) => row.workout_date as string);
      const blocks = saved.map((block, index) => {
        const end = saved[index + 1]?.start_date ?? null;
        const own = (day: string) => day >= block.start_date && (!end || day < end);
        return {
          ...block,
          end_date: end,
          workout_count: days.filter(own).length,
          strength_workout_count: strength.filter(own).length,
        };
      });
      const earlier = (day: string) => !saved.length || day < saved[0].start_date;
      return {
        blocks,
        earlier_workout_count: days.filter(earlier).length,
        earlier_strength_workout_count: strength.filter(earlier).length,
        history_start: days.length ? minDay(...days) : null,
        fresh_starts: [...this.db.blocks.fresh_starts].sort(),
        body_fresh_starts: [...this.db.blocks.body_fresh_starts].sort(),
      };
    });
  }

  blockOn(day: string): Row | null {
    const { blocks } = this.blocks();
    for (let index = blocks.length - 1; index >= 0; index -= 1)
      if (blocks[index].start_date <= day) return blocks[index];
    return null;
  }

  freshStartOn(day: string): string | null {
    return this.blocks().fresh_starts.filter((start: string) => start <= day).pop() ?? null;
  }

  /** Exercise id to machine photo id to the multiplier onto its reference machine. */
  weightFactors(): Record<string, Record<string, number>> {
    return this.memo('factors', () => {
      const factors: Record<string, Record<string, number>> = {};
      for (const [exercise, mapping] of Object.entries(this.db.weight_mappings)) {
        if (!mapping.enabled || !mapping.reference_machine_id) continue;
        factors[exercise] = {};
        for (const machine of mapping.machines)
          if (machine.id !== mapping.reference_machine_id && machine.machine_kg > 0 && machine.reference_kg > 0)
            factors[exercise][machine.id] = machine.reference_kg / machine.machine_kg;
      }
      return factors;
    });
  }

  workoutType(workout: Row): Row | null {
    if (!workout.workout_type_id) return null;
    return this.db.workout_types.find((item) => item.id === workout.workout_type_id) ?? null;
  }

  /** A workout with its exercises written out in full. */
  workoutRead(workout: Row): Row {
    return {
      ...workout,
      workout_type: this.workoutType(workout),
      movements: workout.movements.map(({ exercise_id: id, ...movement }: Row) => ({
        ...movement,
        exercise: this.exercise(id),
      })),
    };
  }

  /** A workout as the compact snapshot sends it: exercises by id. */
  workoutCompact = (workout: Row): Row => ({ ...workout, workout_type: this.workoutType(workout) });

  /** Days to their workouts, for the shared profile's calendar. */
  byDay = () => this.memo('days', () => groupBy(this.newestFirst(), (row) => row.workout_date as string));
}

export function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));
}

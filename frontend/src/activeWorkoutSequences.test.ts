import { expect, it } from 'vitest';
import { ActiveWorkoutSynchronizer, type SharedWorkoutSnapshot } from './activeWorkoutSynchronizer';
import { SharedWorkoutServer } from './sharedWorkoutTestServer';
import { noteUnansweredDraftSave } from './unansweredDraftSaves';
import type { ActiveWorkoutDraft, DraftStorage } from './workoutDraft';

// Generated sequences: devices log, edit, remove and undo while answers and saves get lost and the
// app closes. Whatever happens, nothing typed on any device is gone without a question, and what
// was removed on purpose never comes back without one.

type Movement = ActiveWorkoutDraft['movements'][number];
type Rows = Movement[];

const SESSION = '6b0e4a8c-3f1d-4e2a-9c5b-7d8e9f0a1b2c';
const START = Date.UTC(2026, 11, 24, 9);

const set = (key: string, reps: number) =>
  ({ key, weight_kg: 60, reps, completed: true }) as Movement['sets'][number];
const exercise = (key: string, sets: Movement['sets']): Movement => ({
  key,
  exerciseId: key,
  notes: '',
  machinePhotoIds: [],
  supersetKey: null,
  isComplete: false,
  sets,
});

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

/** What people did, to compare the outcome with. */
class Ledger {
  /** Every value a device gave a field (`<set or exercise key> <field>`), its last one kept. */
  values = new Map<string, Map<number, unknown>>();
  /** Which devices removed a set or exercise, and whether they still want it gone. */
  removed = new Map<string, Map<number, boolean>>();
  typed = new Set<string>();

  value(field: string, device: number, value: unknown) {
    this.values.set(field, (this.values.get(field) ?? new Map()).set(device, value));
  }
  remove(keys: string[], device: number, gone: boolean) {
    for (const key of keys)
      this.removed.set(key, (this.removed.get(key) ?? new Map()).set(device, gone));
  }

  /** What is wrong with the workout every device ended up with. */
  faults(rows: Rows): string[] {
    const present = new Set(rows.flatMap((row) => [row.key, ...row.sets.map((item) => item.key)]));
    const faults: string[] = [];
    for (const key of this.typed) {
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
    const orders = [...(this.values.get('order')?.values() ?? [])] as string[][];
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
  const first: ActiveWorkoutDraft = {
    version: 1,
    clientSessionId: SESSION,
    startedAt: START,
    updatedAt: START,
    lastActiveAt: START,
    name: 'Legs',
    workoutDate: '2026-12-24',
    category: 'lower',
    notes: '',
    movements: [
      exercise('squat', [set('squat-1', 8), set('squat-2', 8)]),
      exercise('curl', [set('curl-1', 12)]),
      exercise('press', [set('press-1', 5)]),
    ],
  };
  const server = new SharedWorkoutServer({ revision: 0, draft: null }, older);
  const setup = { device: 'setup', number: 1 };
  await server.put({ revision: 0, base: null, draft: first, save: setup });
  const agreed = await server.read();
  const ledger = new Ledger();
  for (const row of first.movements)
    for (const key of [row.key, ...row.sets.map((item) => item.key)]) ledger.typed.add(key);
  const log: string[] = [];

  const devices = Array.from({ length: chance(0.3) ? 3 : 2 }, (_, id) => {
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
      undo: [] as { keys: string[]; back: (rows: Rows) => void }[],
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
            queued: () => false,
            changed: () => undefined,
            connectionFailure: () => true,
            newId: () => unique(`device ${id} start `),
            unanswered: (put) => noteUnansweredDraftSave('me', put, storage),
          },
          structuredClone(box.base),
        ),
      sync: null as unknown as ActiveWorkoutSynchronizer,
    };
    box.sync = box.open();
    return box;
  });

  /** One thing a person does on a device's screen. */
  function act({ id, undo }: (typeof devices)[number], rows: Rows): string | null {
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
    switch (pick(['set', 'exercise', 'edit', 'remove', 'delete', 'swap', 'superset', 'order'])) {
      case 'set': {
        if (!row) return null;
        const key = unique(`${row.key}-`);
        row.sets.push(set(key, count));
        ledger.typed.add(key);
        return `logs ${key}`;
      }
      case 'exercise': {
        const key = unique('added');
        rows.push(exercise(key, [set(`${key}-1`, count)]));
        ledger.typed.add(key).add(`${key}-1`);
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
      case 'remove': {
        if (!row) return null;
        const index = rows.indexOf(row);
        const keys = [row.key, ...row.sets.map((item) => item.key)];
        rows.splice(index, 1);
        ledger.remove(keys, id, true);
        undo.push({ keys, back: (now) => void now.splice(index, 0, structuredClone(row)) });
        return `removes ${row.key}`;
      }
      case 'delete': {
        if (!row?.sets.length) return null;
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
      case 'swap':
      case 'superset': {
        if (!row) return null;
        const field = chance(0.5) ? 'exerciseId' : 'supersetKey';
        const write = (now: Rows, value: string | null) => {
          const item = now.find((entry) => entry.key === row.key);
          if (item) Object.assign(item, { [field]: value });
        };
        change<string | null>(`${row.key} ${field}`, row[field], unique('id '), write);
        return `changes ${field} of ${row.key}`;
      }
      default: {
        if (rows.length < 2) return null;
        const before = rows.map((item) => item.key);
        rows.push(rows.shift()!);
        ledger.value('order', id, before.slice(1).concat(before[0]));
        undo.push({
          keys: [],
          back: (now) => {
            now.sort((a, b) => before.indexOf(a.key) - before.indexOf(b.key));
            ledger.value(
              'order',
              id,
              now.map((item) => item.key),
            );
          },
        });
        return 'moves the first exercise last';
      }
    }
  }

  const asked = () => devices.some((device) => device.sync.status === 'conflict');
  let clock = START;
  for (let step = 0; step < 12 && !asked(); step += 1) {
    const device = pick(devices);
    if (chance(0.15)) {
      device.sync = device.open();
      device.undo.length = 0;
      log.push(`${device.id} reopens`);
    }
    if (chance(0.8) && device.local) {
      device.local = structuredClone(device.local);
      const rows = device.local.movements;
      const last = device.undo.at(-1);
      let what: string | null;
      // Undo counts while what it brings back is still away.
      if (last && chance(0.5)) {
        device.undo.pop();
        const present = rows.flatMap((row) => [row.key, ...row.sets.map((item) => item.key)]);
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
      device.link = pick(['ok', 'ok', 'lost', 'lost', 'unsent', 'offline']);
      const mine = JSON.stringify(device.local);
      await device.sync.sync();
      log.push(`${device.id} syncs: ${device.link}, ${device.sync.status}`);
      if (device.sync.status !== 'synced') expect(JSON.stringify(device.local)).toBe(mine);
    }
  }
  for (const device of devices) device.link = 'ok';
  for (let round = 0; round < 4 && !asked(); round += 1)
    for (const device of devices) await device.sync.sync();
  if (asked()) return { asked: true, faults: [], log };

  const { draft } = await server.read();
  const rows = draft!.movements;
  const faults = ledger.faults(rows);
  for (const device of devices)
    if (JSON.stringify(device.local?.movements) !== JSON.stringify(rows))
      faults.push(`device ${device.id} shows another workout`);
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
    // Asking is no way out: most sequences end without a question. A server from before saves were
    // numbered can't tell what arrived, so there it is asked far more often.
    if (!older) expect(settled / RUNS).toBeGreaterThan(0.5);
  },
);

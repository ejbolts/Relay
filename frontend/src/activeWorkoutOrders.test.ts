import { expect, it } from 'vitest';
import {
  ActiveWorkoutSynchronizer,
  type FinishFields,
  type SharedWorkoutSnapshot,
} from './activeWorkoutSynchronizer';
import { SharedWorkoutServer } from './sharedWorkoutTestServer';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import { noteUnansweredDraftSave, ownLostSaveRevision } from './unansweredDraftSaves';
import type { ActiveWorkoutDraft, DraftStorage } from './workoutDraft';

// Every order of a workout's steps on a phone with every kind of bad connection, alone and beside
// a second phone that is always online and logs into the same workout. `activeWorkoutSequences`
// draws longer sessions at random; the short ones here are complete.

type Movement = ActiveWorkoutDraft['movements'][number];

const STEPS = ['log', 'undo', 'discard', 'finish', 'wait'] as const;
const LINKS = ['ok', 'lost', 'unsent', 'offline'] as const;
type Step = [(typeof STEPS)[number], (typeof LINKS)[number]];

const keysOf = (rows: Movement[]) => rows.map((row) => row.key);

async function run(plan: Step[], second: boolean) {
  const server = new SharedWorkoutServer({ revision: 0, draft: null });
  let count = 0;
  /** What is wanted in each workout, and what was there when it was finished or discarded. */
  const wanted = new Map<string, Set<string>>();
  const saved = new Map<string, string[]>();
  const discarded = new Map<string, string[]>();

  const phone = (name: string) => {
    const items = new Map<string, string>();
    const storage: DraftStorage = {
      getItem: (key) => items.get(key) ?? null,
      setItem: (key, value) => void items.set(key, value),
      removeItem: (key) => void items.delete(key),
    };
    const box = {
      local: null as ActiveWorkoutDraft | null,
      link: 'ok' as (typeof LINKS)[number],
      queue: [] as { fields: FinishFields; draft: ActiveWorkoutDraft }[],
      asks: false,
      /** Logs an exercise with one set, starting a workout for it when none is live. */
      log() {
        const key = `${name}${++count}`;
        const draft = box.local ?? {
          version: 1,
          clientSessionId: `workout ${count}`,
          startedAt: 1,
          updatedAt: 1,
          name: 'Legs',
          workoutDate: '2026-12-24',
          category: 'lower',
          notes: '',
          movements: [],
        };
        const row = { key, exerciseId: key, notes: '', machinePhotoIds: [], supersetKey: null };
        const sets = [{ key: `${key}-1`, weight_kg: 60, reps: 5, completed: true }];
        box.local = {
          ...draft,
          updatedAt: count,
          movements: [...draft.movements, { ...row, sets } as unknown as Movement],
        } as ActiveWorkoutDraft;
        const workout = draft.clientSessionId!;
        wanted.set(workout, (wanted.get(workout) ?? new Set()).add(key));
        return key;
      },
      async sync() {
        const reaches = box.link === 'ok' || box.link === 'lost';
        for (const item of reaches ? [...box.queue] : []) {
          const workout = item.draft.clientSessionId!;
          const send = (fields: FinishFields) =>
            server.finish(workout, fields, item.draft.movements);
          let taken = send(item.fields);
          if (!taken) {
            const refused = { pendingSave: { userId: 'me', payload: item.fields } };
            const note = noteUnansweredDraftSave('me', undefined, storage);
            const own = ownLostSaveRevision(refused as FinishedWorkout, note, server.read());
            taken = own !== null && send({ ...item.fields, active_workout_revision: own });
          }
          if (taken) saved.set(workout, keysOf(item.draft.movements));
          else box.asks = true;
          if (!taken || box.link === 'lost') continue;
          // The server may announce the end before its answer empties the queue.
          if (second) await synchronizer.sync();
          box.queue = box.queue.filter((other) => other !== item);
        }
        await synchronizer.sync();
        box.asks ||= synchronizer.status === 'conflict';
      },
      finishFields: () => synchronizer.finishFields(),
    };
    const reach = (request: 'read' | 'put') => {
      if (box.link === 'offline' || (box.link === 'unsent' && request === 'put'))
        throw new TypeError('Failed to fetch');
    };
    const synchronizer = new ActiveWorkoutSynchronizer(
      {
        read: async () => {
          reach('read');
          return server.read();
        },
        put: async (change) => {
          reach('put');
          const answer = await server.put(change);
          if (box.link === 'lost') throw new TypeError('Request timed out');
          return answer;
        },
        local: () => box.local,
        apply: (draft) => {
          box.local = draft;
          return true;
        },
        saveBase: () => undefined,
        queued: (workout) => box.queue.some((item) => item.draft.clientSessionId === workout),
        changed: () => undefined,
        connectionFailure: () => true,
        newId: () => `${name} start ${++count}`,
        unanswered: (put) => noteUnansweredDraftSave('me', put, storage),
      },
      { revision: 0, draft: null } as SharedWorkoutSnapshot,
    );
    return box;
  };

  const here = phone('here');
  const others = second ? [phone('there')] : [];
  const asks = () => [here, ...others].some((box) => box.asks);
  let last: string | null = null;
  for (const [step, link] of plan) {
    if (asks()) break;
    here.link = link;
    const workout = here.local?.clientSessionId;
    if (step === 'log') last = here.log();
    if (step === 'undo' && here.local) {
      const undone = last;
      const movements = here.local.movements.filter((row) => row.key !== undone);
      if (undone && movements.length < here.local.movements.length)
        wanted.get(workout!)!.delete(undone);
      here.local = { ...here.local, updatedAt: ++count, movements };
      last = null;
    }
    if (step === 'discard' && here.local) {
      discarded.set(workout!, keysOf(here.local.movements));
      here.local = null;
    }
    if (step === 'finish' && here.local) {
      // Refused when another device's sets just came in: finish again after a look at them.
      const fields = await here.finishFields().catch(() => null);
      if (fields) {
        here.queue.push({ fields, draft: here.local });
        here.local = null;
      }
    }
    await here.sync();
    for (const there of others) {
      if (!asks()) await there.sync();
      if (!there.local || asks()) continue;
      there.log();
      await there.sync();
    }
  }
  here.link = 'ok';
  for (let round = 0; round < 3; round += 1)
    for (const box of [here, ...others]) if (!asks()) await box.sync();
  if (asks()) return 'asks';

  const live = server.read().draft;
  if (JSON.stringify(here.local?.movements) !== JSON.stringify(live?.movements)) return 'differs';
  for (const [workout, keys] of wanted) {
    const isLive = live?.clientSessionId === workout;
    const ended = saved.get(workout) ?? discarded.get(workout);
    if (isLive && ended) return 'came back';
    const kept = isLive ? keysOf(live.movements) : (ended ?? []);
    if ([...keys].some((key) => !kept.includes(key))) return 'lost';
    if (kept.some((key) => !keys.has(key))) return 'removed one came back';
  }
  return 'fine';
}

const every: Step[] = STEPS.flatMap((step) => LINKS.map((link): Step => [step, link]));
/** A workout starts while the connection is as `link` says, and two steps follow. */
const plans = (link: Step[1]) =>
  every.flatMap((one) => every.map((two): Step[] => [['log', link], one, two]));

it.each(LINKS)('keeps everything and asks nothing on one phone (started: %s)', async (link) => {
  for (const plan of plans(link)) expect(await run(plan, false), plan.join(' then ')).toBe('fine');
});

it.each(LINKS)('keeps what a second phone logs, or asks (started: %s)', async (link) => {
  let settled = 0;
  for (const plan of plans(link)) {
    const result = await run(plan, true);
    expect(['fine', 'asks'], `${plan.join(' then ')}: ${result}`).toContain(result);
    if (result === 'fine') settled += 1;
  }
  // Asking is no way out: most orders settle by themselves.
  expect(settled / plans(link).length).toBeGreaterThan(0.4);
});

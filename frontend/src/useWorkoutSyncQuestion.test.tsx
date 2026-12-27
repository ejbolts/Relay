// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WorkoutSyncConflict } from './activeWorkoutSynchronizer';
import type { TrackedWorkout } from './types';
import { syncQuestionReady, useWorkoutSyncQuestion } from './useWorkoutSyncQuestion';
import type { ActiveWorkoutDraft } from './workoutDraft';

const draft = {
  version: 1,
  clientSessionId: 'session',
  name: 'Push day',
  category: 'push',
  notes: '',
  movements: [],
} as unknown as ActiveWorkoutDraft;

async function questionFor(conflict: WorkoutSyncConflict | null) {
  let question: WorkoutSyncConflict | null = null;
  const read = vi.fn(async () => undefined);
  function Probe() {
    question = useWorkoutSyncQuestion(conflict, [], true, read);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Probe />));
  await act(async () => root.unmount());
  return { question, reads: read.mock.calls.length };
}

it('has nothing to ask once the workout has ended on both devices', async () => {
  const ended = { local: null, remote: { revision: 3, draft: null } };
  expect(await questionFor(ended)).toEqual({ question: null, reads: 0 });
});

it('asks at once while the other device still has a workout open', async () => {
  const remote = { revision: 3, draft };
  for (const local of [draft, null])
    expect(await questionFor({ local, remote })).toEqual({ question: { local, remote }, reads: 0 });
});

it('asks about a workout that is open only here once the workouts were read', async () => {
  const conflict = { local: draft, remote: { revision: 3, draft: null } };
  expect(await questionFor(conflict)).toEqual({ question: conflict, reads: 1 });
});

describe('waiting for the finished workout', () => {
  const ended = { local: draft, remote: { revision: 3, draft: null } };
  const finished = {
    ...{ id: 'w1', client_session_id: 'session', revision: 2, name: 'Push day', notes: 'Longer' },
    movements: [{ exercise: { id: 'curl' }, notes: null, sets: [{ completed: true, reps: 8 }] }],
  } as unknown as TrackedWorkout;
  let asked: boolean;
  const root = { current: createRoot(document.createElement('div')) };
  const never = () => new Promise<never>(() => undefined);
  async function show(
    conflict: WorkoutSyncConflict,
    workouts: TrackedWorkout[] = [],
    opened = true,
    read: () => Promise<unknown> = never,
  ) {
    function Probe() {
      asked = useWorkoutSyncQuestion(conflict, workouts, opened, read) !== null;
      return null;
    }
    await act(async () => root.current.render(<Probe />));
  }
  const pass = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

  beforeEach(() => {
    vi.useFakeTimers();
    root.current = createRoot(document.createElement('div'));
  });
  afterEach(async () => {
    await act(async () => root.current.unmount());
    vi.useRealTimers();
  });

  it('asks at once when it is loaded already', async () => {
    const read = vi.fn(never);
    await show(ended, [finished], true, read);
    expect(asked).toBe(true);
    expect(read).not.toHaveBeenCalled();
  });

  it('reads a workout opened again anew, unless the loaded one is newer', async () => {
    const again = { ...draft, resumingWorkoutId: 'w1', clientSessionId: 'again' };
    const from = (resumingWorkoutRevision: number) => ({
      ...ended,
      local: { ...again, resumingWorkoutRevision },
    });
    await show(from(2), [finished]);
    expect(asked).toBe(false);
    await show(from(1), [finished]);
    expect(asked).toBe(true);
  });

  it('waits 15 seconds in all, however late the app has opened', async () => {
    let open = () => undefined as void;
    function Probe() {
      const [opened, setOpened] = useState(false);
      open = () => setOpened(true);
      asked = useWorkoutSyncQuestion(ended, [], opened, never) !== null;
      return null;
    }
    await act(async () => root.current.render(<Probe />));
    await pass(12_000);
    await act(async () => open());
    await pass(2_900);
    expect(asked).toBe(false);
    await pass(200);
    expect(asked).toBe(true);
  });

  it('lets Finish wait for the question, and then no longer than 2 seconds', async () => {
    await show(ended);
    let ready = false;
    void syncQuestionReady(ended).then(() => (ready = true));
    await pass(1_900);
    expect([asked, ready]).toEqual([false, false]);
    await pass(200);
    expect([asked, ready]).toEqual([true, true]);
    // Nothing to wait for any more.
    await syncQuestionReady(ended);
  });

  it('lets Finish wait for a question that its own sync brought up', async () => {
    let ready = false;
    void syncQuestionReady(ended).then(() => (ready = true));
    await pass(10);
    await show(ended);
    await pass(1_900);
    expect([asked, ready]).toEqual([false, false]);
    await pass(200);
    expect([asked, ready]).toEqual([true, true]);
  });
});

// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import type { WorkoutSyncConflict } from './activeWorkoutSynchronizer';
import { useWorkoutSyncQuestion } from './useWorkoutSyncQuestion';
import type { ActiveWorkoutDraft } from './workoutDraft';

const draft = {
  version: 1,
  clientSessionId: 'session',
  name: 'Push day',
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

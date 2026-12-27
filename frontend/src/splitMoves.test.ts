import { beforeEach, expect, it, vi } from 'vitest';
import { createSplitMoves, splitMoveFailure, splitSkipMoves, type SplitMove } from './splitMoves';
import { splitSkipMove, type SplitPlace } from './splitSkip';
import type { DashboardData, SplitPosition, TrainingSplit, WorkoutRecommendation } from './types';
import { DEFAULT_WORKOUT_TYPES } from './workoutTypes';

const today = '2026-12-27';
const split: TrainingSplit = {
  name: 'PPL',
  enabled: true,
  start_date: '2026-12-01',
  progression: 'workouts',
  next_step: 0,
  next_date: today,
  steps: [{ workout_type_id: 'push' }, { workout_type_id: 'pull' }, { workout_type_id: 'lower' }],
};
const home = {
  recommendation: { category: 'push', split_name: 'PPL', session_name: 'Push workout' },
  training_split: split,
} as DashboardData;

/** What the server answers for a step; an older one leaves out Up next. */
const answer = (step: number, named = true): SplitPosition => ({
  ...split,
  next_step: step,
  ...(named && {
    recommendation: { split_name: 'PPL', reason: `Server's day ${step}` } as WorkoutRecommendation,
  }),
});

/** Skips from what is shown now, as Home does. */
function setUp() {
  const requests: { step: number; reply: (value: SplitPosition | Error) => Promise<void> }[] = [];
  let server: SplitPlace = home;
  let shown: SplitPlace | null = null;
  const settled = vi.fn();
  const failed = vi.fn();
  let account = 'mine';
  const moveSplit = createSplitMoves({
    save: ({ step }) =>
      new Promise((resolve, reject) =>
        requests.push({
          step,
          reply: async (value) => {
            if (value instanceof Error) reject(value);
            else resolve(value);
            await new Promise((done) => setTimeout(done));
          },
        }),
      ),
    show: (place) => (shown = place),
    saved: (place) => (server = place),
    settled,
    failed,
    signedIn: () => account === 'mine',
  });
  const current = () => ({ ...home, ...server, ...shown }) as DashboardData;
  const step = () => current().training_split!.next_step;
  let clock = 0;
  const skip = (after = 1000): { undo: SplitMove; moved: boolean } => {
    const { training_split, recommendation } = current();
    const move = splitSkipMove(training_split, recommendation, false, today)!;
    const moves = splitSkipMoves(current(), move, DEFAULT_WORKOUT_TYPES, today);
    return { undo: moves.undo, moved: moveSplit(moves.skip, (clock += after)) };
  };
  const signOut = () => (account = 'another');
  return { requests, current, step, skip, moveSplit, settled, failed, signOut };
}

let moves: ReturnType<typeof setUp>;
beforeEach(() => {
  moves = setUp();
});

it('shows the next day before the server answers, and then what it answered', async () => {
  moves.skip();
  expect(moves.step()).toBe(1);
  expect(moves.current().recommendation).toMatchObject({ category: 'pull', scheduled_date: today });
  expect(moves.settled).not.toHaveBeenCalled();
  await moves.requests[0].reply(answer(1));
  expect(moves.current().recommendation.reason).toBe("Server's day 1");
  expect(moves.current().training_split).not.toHaveProperty('recommendation');
  expect(moves.settled).toHaveBeenCalledOnce();
});

it('keeps the day it worked out when an older server names none', async () => {
  moves.skip();
  await moves.requests[0].reply(answer(1, false));
  expect(moves.current().recommendation.category).toBe('pull');
  expect(moves.step()).toBe(1);
});

it('saves quick moves in order, one at a time, and only the last one waiting', async () => {
  moves.skip();
  const { undo } = moves.skip();
  expect(moves.step()).toBe(2);
  moves.moveSplit(undo);
  expect(moves.step()).toBe(1);
  moves.skip();
  expect(moves.requests.map(({ step }) => step)).toEqual([1]);
  // The answer to the first one never takes Home back to its day.
  await moves.requests[0].reply(answer(1));
  expect(moves.step()).toBe(2);
  expect(moves.requests.map(({ step }) => step)).toEqual([1, 2]);
  expect(moves.settled).not.toHaveBeenCalled();
  await moves.requests[1].reply(answer(2));
  expect(moves.step()).toBe(2);
  expect(moves.settled).toHaveBeenCalledOnce();
  // Nothing is left behind: the next skip is saved as well.
  moves.skip();
  expect(moves.requests.map(({ step }) => step)).toEqual([1, 2, 0]);
});

it('goes back to the last saved day when a save fails', async () => {
  moves.skip();
  await moves.requests[0].reply(answer(1));
  moves.skip();
  expect(moves.step()).toBe(2);
  const reason = new Error('No signal.');
  await moves.requests[1].reply(reason);
  expect(moves.step()).toBe(1);
  expect(moves.failed).toHaveBeenCalledWith(reason, expect.objectContaining({ step: 2 }));
  expect(moves.settled).toHaveBeenCalledOnce();
});

it('still saves a later move when an earlier one fails', async () => {
  moves.skip();
  moves.skip();
  await moves.requests[0].reply(new Error('No signal.'));
  expect(moves.failed).not.toHaveBeenCalled();
  expect(moves.step()).toBe(2);
  await moves.requests[1].reply(answer(2));
  expect(moves.step()).toBe(2);
  expect(moves.failed).not.toHaveBeenCalled();
});

it('saves nothing more and says nothing once the account has signed out', async () => {
  moves.skip();
  moves.skip();
  moves.signOut();
  await moves.requests[0].reply(new Error('The signed-in account changed.'));
  expect(moves.requests).toHaveLength(1);
  expect(moves.failed).not.toHaveBeenCalled();
  expect(moves.settled).not.toHaveBeenCalled();
});

it('takes a double tap for one skip, but never holds up Undo', () => {
  const { undo } = moves.skip();
  expect(moves.skip(200).moved).toBe(false);
  expect(moves.step()).toBe(1);
  expect(moves.moveSplit(undo, 1201)).toBe(true);
  expect(moves.step()).toBe(0);
  expect(moves.skip(400).moved).toBe(true);
});

it('puts back the day as it was, with its exercises', () => {
  const { undo } = moves.skip();
  expect(undo.place.recommendation).toBe(home.recommendation);
  expect(undo).toMatchObject({ step: 0, undo: true });
});

it('says that a move was not saved, and why', () => {
  expect(splitMoveFailure({ undo: false }, new Error('No signal.'))).toBe(
    "Your skip wasn't saved. No signal.",
  );
  expect(splitMoveFailure({ undo: true }, 'gone')).toBe("Undo wasn't saved.");
});

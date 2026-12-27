// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { buildFinishSummary } from './finishSummary';
import { feedStats, friendSession } from './friendFeedData';
import { groupWorkoutsByWeek, strengthSets } from './trainingSummary';
import type { Exercise, TrackedWorkout, WorkoutInput, WorkoutSetInput } from './types';
import {
  calendarDayLabel,
  calendarDaySets,
  calendarExerciseLabel,
  finishQuestion,
  loggedSetsLabel,
  unfinishedSetsLabel,
  workoutSetCounts,
} from './workoutSetCounts';
import { createWorkoutSet } from './workoutSets';

const exercise = (id: string, kind: Exercise['kind'] = 'strength') =>
  ({ id, name: id, kind, muscle_group: 'Chest' }) as Exercise;
const bench = exercise('bench');
const run = exercise('run', 'cardio');
const set = (values: Partial<WorkoutSetInput> = {}): WorkoutSetInput => ({
  ...createWorkoutSet('strength', undefined, false),
  weight_kg: 60,
  reps: 8,
  completed: true,
  ...values,
});
const warmup = (values: Partial<WorkoutSetInput> = {}) =>
  set({ set_type: 'warmup', warmup: true, reps: 10, ...values });
const cardio = (values: Partial<WorkoutSetInput> = {}) =>
  set({ weight_kg: null, reps: null, duration_seconds: 1_800, ...values });

describe('the sets of a workout in progress', () => {
  const movements = [
    {
      exercise: bench,
      sets: [
        warmup(),
        set(),
        set({ set_type: 'drop', reps: 5 }),
        // Missed outright, left unticked, and left empty.
        set({ failed: true, reps: 0 }),
        set({ completed: false }),
        set({ completed: false, weight_kg: null, reps: null }),
      ],
    },
    { exercise: run, sets: [cardio()] },
  ];

  it('are the same number in the logger, the finish popup, history, the feed and on Home', () => {
    const counts = workoutSetCounts(movements);
    expect(counts).toEqual({
      working: { ticked: 2, unticked: 1 },
      warmups: { ticked: 1, unticked: 0 },
      cardio: { ticked: 1, unticked: 0 },
      reps: 13,
    });

    const payload = {
      name: 'Push',
      workout_date: '2026-12-01',
      category: 'push',
      movements: movements.map((movement) => ({
        exercise_id: movement.exercise.id,
        machine_photo_ids: [],
        sets: movement.sets.filter((item) => item.completed),
      })),
    } as unknown as WorkoutInput;
    expect(buildFinishSummary(payload, [bench, run], [], 0).sets).toBe(2);

    const saved = {
      id: 'w',
      name: 'Push',
      category: 'push',
      workout_date: '2026-12-01',
      movements,
    } as unknown as TrackedWorkout;
    expect(strengthSets(saved)).toHaveLength(2);
    expect(groupWorkoutsByWeek([saved], 1)[0].sets).toBe(2);
    expect(friendSession(saved).detail).toBe('2 sets');
    expect(feedStats(saved, 'kg')[0]).toBe('2 sets');
  });

  it('read as cardio while nothing else is logged', () => {
    expect(loggedSetsLabel(0)).toBe('0 sets');
    expect(loggedSetsLabel(1)).toBe('1 set');
    expect(loggedSetsLabel(0, 2)).toBe('2 cardio');
    expect(loggedSetsLabel(3, 1)).toBe('3 sets');
  });

  it('are the same number when Relay asks about a workout left running', () => {
    const logged = (...sets: WorkoutSetInput[]) =>
      unfinishedSetsLabel(workoutSetCounts([{ exercise: bench, sets }]));
    expect(unfinishedSetsLabel(workoutSetCounts(movements))).toBe('2 sets');
    expect(logged(warmup(), set())).toBe('1 set');
    // It is asked about because something is logged, so it never says none is.
    expect(logged(warmup())).toBe('1 warm-up');
    expect(unfinishedSetsLabel(workoutSetCounts([{ exercise: run, sets: [cardio()] }]))).toBe(
      '1 cardio',
    );
  });
});

describe('a calendar day', () => {
  const line = (kind: Exercise['kind'] | undefined, set_count: number) => ({
    exercise_name: kind ?? 'older',
    kind,
    set_count,
    bodyweight_kg: null,
  });
  const day = (...exercises: ReturnType<typeof line>[]) => ({
    set_count: exercises.reduce((sum, item) => sum + item.set_count, 0),
    workouts: [
      { id: 'w', name: 'Push', category: 'push' as const, duration_minutes: 45, exercises },
    ],
  });

  it('names cardio and leaves its entries out of the sets', () => {
    expect(calendarExerciseLabel(line('strength', 1))).toBe('1 set');
    expect(calendarExerciseLabel(line('cardio', 4))).toBe('Cardio');
    expect(calendarDaySets(day(line('strength', 3), line('cardio', 4)))).toBe(3);
    expect(calendarDaySets(day(line('cardio', 4)))).toBe(0);
  });

  it('says what it opens: workouts, and cardio-only ones as cardio', () => {
    const entry = (...exercises: ReturnType<typeof line>[]) => ({
      ...day(...exercises).workouts[0],
    });
    const label = (...workouts: ReturnType<typeof entry>[]) =>
      calendarDayLabel({ workout_count: workouts.length, workouts });
    const lift = entry(line('strength', 3), line('cardio', 1));
    const run = entry(line('cardio', 1));
    expect(label(lift)).toBe('1 workout');
    expect(label(lift, lift)).toBe('2 workouts');
    expect(label(lift, run)).toBe('1 workout and 1 cardio');
    expect(label(run)).toBe('1 cardio');
    expect(label(entry(line(undefined, 1)))).toBe('1 workout');
    expect(calendarDayLabel({ workout_count: 2, workouts: [] })).toBe('2 workouts');
  });

  it("keeps the count of an older server, and of a friend's day without its workouts", () => {
    expect(calendarExerciseLabel(line(undefined, 4))).toBe('4 sets');
    expect(calendarDaySets(day(line(undefined, 4)))).toBe(4);
    expect(calendarDaySets({ set_count: 5, workouts: [] })).toBe(5);
  });
});

describe("Finish's question", () => {
  const ask = (...movements: Parameters<typeof workoutSetCounts>[0]) =>
    finishQuestion(workoutSetCounts(movements));
  const off = { completed: false };

  it('counts working sets and names warm-ups and cardio beside them', () => {
    expect(ask({ exercise: bench, sets: [set(), set(off)] })).toEqual({
      headline: '1 of 2 working sets ticked',
      note: "Unticked sets won't count.",
    });
    expect(
      ask(
        { exercise: bench, sets: [warmup(), set(), set(off), set(off)] },
        { exercise: run, sets: [cardio(), cardio()] },
      ),
    ).toEqual({
      headline: '1 of 3 working sets ticked',
      note: "1 warm-up ticked. 2 cardio sets ticked. Unticked sets won't count.",
    });
  });

  it('says where the unticked entry is when every working set is ticked', () => {
    expect(
      ask(
        { exercise: bench, sets: [warmup(), warmup(off), set()] },
        { exercise: run, sets: [cardio(off)] },
      ),
    ).toEqual({
      headline: '1 of 1 working sets ticked',
      note: "1 of 2 warm-ups ticked. 0 of 1 cardio sets ticked. Unticked sets won't count.",
    });
  });

  it('counts all sets when there are no working sets to count', () => {
    expect(ask({ exercise: run, sets: [cardio(), cardio(off)] }).headline).toBe(
      '1 of 2 sets ticked',
    );
    expect(ask({ exercise: bench, sets: [warmup(off)] }).headline).toBe('0 of 1 sets ticked');
  });
});

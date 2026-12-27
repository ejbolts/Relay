import type { ExerciseKind, HeatmapDay, WorkoutSetInput } from './types';
import { setKindOf } from './setFieldValues';
import { hasRecordedPerformance, isCompletedWorkingSet } from './workoutSets';

// What a workout in progress has logged, counted as the finish popup, history and the feed count
// it: working sets of strength exercises. Warm-ups and cardio are named beside them, not added in.

type CountedMovement = { exercise: { kind: ExerciseKind }; sets: WorkoutSetInput[] };

/** Ticked entries, and entered ones left unticked, which finishing leaves out. */
export interface TickedCount {
  ticked: number;
  unticked: number;
}

export interface WorkoutSetCounts {
  working: TickedCount;
  warmups: TickedCount;
  cardio: TickedCount;
  /** Reps of the ticked working sets. */
  reps: number;
}

export function workoutSetCounts(movements: CountedMovement[]): WorkoutSetCounts {
  const counts: WorkoutSetCounts = {
    working: { ticked: 0, unticked: 0 },
    warmups: { ticked: 0, unticked: 0 },
    cardio: { ticked: 0, unticked: 0 },
    reps: 0,
  };
  for (const { exercise, sets } of movements)
    for (const item of sets) {
      const group =
        exercise.kind === 'cardio'
          ? counts.cardio
          : setKindOf(item) === 'warmup'
            ? counts.warmups
            : counts.working;
      if (!item.completed) {
        // Rows left empty are not sets.
        if (hasRecordedPerformance(exercise.kind, item)) group.unticked += 1;
      } else if (group !== counts.working) {
        group.ticked += 1;
      } else if (isCompletedWorkingSet(item)) {
        group.ticked += 1;
        counts.reps += item.reps ?? 0;
      }
    }
  return counts;
}

/** The live header's count: "3 sets", or "1 cardio" while cardio is all that is logged. */
export function loggedSetsLabel(sets: number, cardio = 0): string {
  if (!sets && cardio) return `${cardio} cardio`;
  return `${sets} ${sets === 1 ? 'set' : 'sets'}`;
}

/** "1 warm-up", "2 warm-ups". */
export const warmupsLabel = (count: number) => `${count} ${count === 1 ? 'warm-up' : 'warm-ups'}`;

/** What an unfinished workout has logged, as its header says it; its warm-ups when that is all. */
export function unfinishedSetsLabel({ working, warmups, cardio }: WorkoutSetCounts): string {
  if (!working.ticked && !cardio.ticked && warmups.ticked) return warmupsLabel(warmups.ticked);
  return loggedSetsLabel(working.ticked, cardio.ticked);
}

type CalendarExercise = HeatmapDay['workouts'][number]['exercises'][number];

/** An exercise's line on a calendar day: "4 sets", or "Cardio", whose entries are not sets. */
export function calendarExerciseLabel({ kind, set_count }: CalendarExercise): string {
  return kind === 'cardio' ? 'Cardio' : loggedSetsLabel(set_count);
}

/** "2 workouts", "1 workout and 1 cardio": what a calendar day opens. A cardio-only workout is cardio. */
export function calendarDayLabel(day: Pick<HeatmapDay, 'workout_count' | 'workouts'>): string {
  const cardio = (day.workouts ?? []).filter(
    ({ exercises }) => exercises?.length && exercises.every(({ kind }) => kind === 'cardio'),
  ).length;
  const workouts = Math.max(0, day.workout_count - cardio);
  return [
    workouts || !cardio ? `${workouts} ${workouts === 1 ? 'workout' : 'workouts'}` : null,
    cardio ? `${cardio} cardio` : null,
  ]
    .filter(Boolean)
    .join(' and ');
}

/** A calendar day's working sets, without the cardio entries its `set_count` includes. */
export function calendarDaySets(day: Pick<HeatmapDay, 'set_count' | 'workouts'>): number {
  const cardio = (day.workouts ?? [])
    .flatMap((workout) => workout.exercises ?? [])
    .filter((exercise) => exercise.kind === 'cardio')
    .reduce((sum, exercise) => sum + exercise.set_count, 0);
  return Math.max(0, day.set_count - cardio);
}

const total = (count: TickedCount) => count.ticked + count.unticked;

/** "1 warm-up ticked.", or "1 of 2 warm-ups ticked." when some aren't. */
function tickedNote(count: TickedCount, one: string, many: string): string | null {
  if (count.unticked) return `${count.ticked} of ${total(count)} ${many} ticked.`;
  return count.ticked ? `${count.ticked} ${count.ticked === 1 ? one : many} ticked.` : null;
}

/** Finish's question while entered sets aren't ticked: the working sets, then the rest. */
export function finishQuestion({ working, warmups, cardio }: WorkoutSetCounts): {
  headline: string;
  note: string;
} {
  const leftOut = "Unticked sets won't count.";
  if (!total(working)) {
    const ticked = warmups.ticked + cardio.ticked;
    return {
      headline: `${ticked} of ${total(warmups) + total(cardio)} sets ticked`,
      note: leftOut,
    };
  }
  return {
    headline: `${working.ticked} of ${total(working)} working sets ticked`,
    note: [
      tickedNote(warmups, 'warm-up', 'warm-ups'),
      tickedNote(cardio, 'cardio set', 'cardio sets'),
      leftOut,
    ]
      .filter(Boolean)
      .join(' '),
  };
}

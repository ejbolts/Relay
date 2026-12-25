import { liftBestLabel } from './liftWeightDisplay';
import { countedWeight } from './relativeStrength';
import type { LiftBest, LiftComparison } from './types';
import type { WeightUnit } from './weightUnits';

// The head to head's rules, shared with mobile/.

/** The most lifts a head to head can show. */
export const MAX_HEAD_TO_HEAD_LIFTS = 20;

export type LiftLeader = 'you' | 'them' | 'level';

/**
 * What bests of one lift are compared on, highest first: the estimated 1RM, or the least help and
 * then the most reps. Should the two exercises differ, lifting a weight ranks above needing help.
 * The server ranks friends by the same rule (`lift_rank` in backend/app/lift_comparison.py).
 */
function liftRank(best: LiftBest): [number, number] {
  return best.assisted
    ? [countedWeight('help', best.weight_kg) ?? -Infinity, best.reps]
    : [best.estimated_1rm, 0];
}

/** Who leads a lift both members have logged. */
export function leaderOf(lift: LiftComparison): LiftLeader | null {
  if (!lift.yours || !lift.theirs) return null;
  const [yours, yourReps] = liftRank(lift.yours);
  const [theirs, theirReps] = liftRank(lift.theirs);
  const ahead = yours - theirs || yourReps - theirReps;
  if (!ahead) return 'level';
  return ahead > 0 ? 'you' : 'them';
}

function liftCount(lifts: number): string {
  return `${lifts} ${lifts === 1 ? 'lift' : 'lifts'}`;
}

/**
 * Your percentage share of the split bar when both members logged the lift. The leader's part is
 * the longer one: with less help too, or with more reps at the same help. Null when there is
 * nothing to share: one of you logged help and the other a weight.
 */
export function liftBarShare({ yours, theirs }: LiftComparison): number | null {
  if (!yours || !theirs || !yours.assisted !== !theirs.assisted) return null;
  let [mine, other] = [yours.estimated_1rm, theirs.estimated_1rm];
  if (yours.assisted) {
    [mine, other] =
      liftRank(yours)[0] === liftRank(theirs)[0]
        ? [yours.reps, theirs.reps]
        : [theirs.weight_kg, yours.weight_kg];
  }
  return mine + other > 0 ? (mine / (mine + other)) * 100 : null;
}

/** Overall score across the chosen lifts both members have logged, with its spoken summary. */
export function headToHeadScore(chosen: readonly LiftComparison[], memberName: string) {
  const leaders = chosen.map(leaderOf);
  const yours = leaders.filter((leader) => leader === 'you').length;
  const theirs = leaders.filter((leader) => leader === 'them').length;
  const level = leaders.filter((leader) => leader === 'level').length;
  const label = [
    `You lead ${liftCount(yours)}`,
    `${memberName} leads ${liftCount(theirs)}`,
    level ? `${liftCount(level)} level` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return { yours, theirs, level, scored: yours + theirs + level, label };
}

/** Spoken summary of a single head-to-head lift row. */
export function liftRowSummary(lift: LiftComparison, memberName: string, unit: WeightUnit): string {
  return `${lift.name}: you ${lift.yours ? liftBestLabel(lift.yours, unit) : 'no sets yet'}, ${memberName} ${lift.theirs ? liftBestLabel(lift.theirs, unit) : 'no sets yet'}`;
}

/**
 * Chosen lifts lead in their selection order, then the ones both members have logged, then theirs,
 * then yours, then the rest, breaking ties by name.
 */
export function orderLiftsForPicker(
  lifts: readonly LiftComparison[],
  selected: readonly string[],
): Array<LiftComparison & { id: string }> {
  const rank = (lift: LiftComparison) => {
    const position = selected.indexOf(lift.exercise_id);
    if (position >= 0) return position;
    const logged = lift.yours && lift.theirs ? 0 : lift.theirs ? 1 : lift.yours ? 2 : 3;
    return selected.length + logged;
  };
  return lifts
    .map((lift) => ({ ...lift, id: lift.exercise_id }))
    .sort((first, second) => rank(first) - rank(second) || first.name.localeCompare(second.name));
}

/** Toggles one lift in the selection, respecting the maximum lift cap. */
export function toggleLiftSelection(
  current: readonly string[],
  exerciseId: string,
  max = MAX_HEAD_TO_HEAD_LIFTS,
): string[] {
  if (current.includes(exerciseId)) return current.filter((id) => id !== exerciseId);
  if (current.length >= max) return [...current];
  return [...current, exerciseId];
}

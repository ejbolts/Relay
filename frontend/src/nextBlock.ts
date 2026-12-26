import { blockDay, weeksEnd } from './trainingBlocks';
import type { TrainingBlockInput } from './types';

// Starting the next training block, or a deload week, from a block's summary.

export type NextBlockPlan = 'none' | '8' | '12';

/** A next block's planned-end choices, from today. */
export function nextBlockPlanOptions(today: string) {
  return (
    [
      { id: 'none', label: 'No set date' },
      { id: '8', label: '8 weeks' },
      { id: '12', label: '12 weeks' },
    ] as const
  ).map((item) => ({
    ...item,
    detail: item.id === 'none' ? '' : blockDay(weeksEnd(today, Number(item.id)), false),
  }));
}

/** The next block, starting today. */
export function nextBlockInput(name: string, plan: NextBlockPlan, today: string) {
  return {
    name: name.trim(),
    start_date: today,
    planned_end_date: plan === 'none' ? null : weeksEnd(today, Number(plan)),
  } satisfies TrainingBlockInput;
}

/** A deload week's last day. */
export const deloadEnd = (today: string) => weeksEnd(today, 1);

/** A 7-day deload block starting today. */
export function deloadBlockInput(today: string) {
  return {
    name: 'Deload week',
    start_date: today,
    planned_end_date: deloadEnd(today),
    deload: true,
  } satisfies TrainingBlockInput;
}

/** What starting a deload week does. */
export const deloadMessage = (today: string) =>
  `A 7-day deload block starts today and runs to ${blockDay(deloadEnd(today), false)}. Start your next block when it ends.`;

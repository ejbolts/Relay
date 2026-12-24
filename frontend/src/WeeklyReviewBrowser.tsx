import { useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { Icon } from './Icon';
import { useTrainingBlocks } from './trainingBlocksContext';
import type { BodyWeightGoal } from './types';
import { useUserSession } from './userContext';
import type { WeightUnit } from './weightUnits';
import { weeklyReview, type WeeklyReviewData } from './weeklyReview';
import { reviewWeekName as weekName, reviewWeeksLimit } from './weeklyReviewDisplay';
import { WeeklyReviewBlock } from './WeeklyReviewBlock';
import { WeeklyReviewCollection } from './WeeklyReviewCollection';
import { WeeklyReviewSummary } from './WeeklyReviewSummary';
import './muscleSets.css';

export type { WeeklyReviewData } from './weeklyReview';

const NO_GOALS: BodyWeightGoal[] = [];

/** One week's review with arrows to step through the earlier weeks and this week so far. */
export function WeeklyReviewBrowser({
  workouts,
  records,
  measurements,
  muscleWeeks,
  muscleGoal,
  muscleGoals,
  cardioWeeks,
  weightUnit,
  today,
  weekStartDay,
  initialWeeksAgo = 0,
  onOpenProgress,
  onOpenCardio,
  onOpenBody,
}: WeeklyReviewData & {
  weightUnit: WeightUnit;
  initialWeeksAgo?: number;
  onOpenProgress: (exerciseId?: string) => void;
  onOpenCardio: () => void;
  onOpenBody: () => void;
}) {
  const [requestedWeeksAgo, setWeeksAgo] = useState(initialWeeksAgo);
  const limit = reviewWeeksLimit(muscleWeeks.length);
  const weeksAgo = Math.min(requestedWeeksAgo, limit);
  const { blocks } = useTrainingBlocks().config;
  const { user } = useUserSession();
  const [goals, setGoals] = useState(NO_GOALS);
  useEffect(() => {
    let current = true;
    let answered = false;
    // This device's copy first, so a change of weight has its colour offline and on a slow link.
    void api.saved
      .bodyWeightGoals()
      .then((copy) => {
        if (current && copy && !answered) setGoals(copy);
      })
      .catch(() => undefined);
    api
      .listBodyWeightGoals()
      .then((loaded) => {
        answered = true;
        if (current) setGoals(loaded);
      })
      // Without the goals a change of weight stays neutral and a block's other reasons still apply.
      .catch(() => {});
    return () => {
      current = false;
    };
  }, []);
  const review = useMemo(
    () =>
      weeklyReview({
        workouts,
        records,
        measurements,
        muscleWeeks,
        muscleGoal,
        muscleGoals,
        cardioWeeks,
        blocks,
        bodyGoals: goals,
        sex: user?.sex,
        today,
        weekStartDay,
        weeksAgo,
      }),
    [
      workouts,
      records,
      measurements,
      muscleWeeks,
      muscleGoal,
      muscleGoals,
      cardioWeeks,
      blocks,
      goals,
      user?.sex,
      today,
      weekStartDay,
      weeksAgo,
    ],
  );

  return (
    <>
      <div className="muscle-week-nav weekly-review-week-nav" role="group" aria-label="Review week">
        <button
          type="button"
          aria-label="Previous week"
          disabled={weeksAgo >= limit}
          onClick={() => setWeeksAgo(weeksAgo + 1)}
        >
          <Icon name="chevron-left" />
        </button>
        <span aria-live="polite">{weekName(weeksAgo)}</span>
        <button
          type="button"
          aria-label="Next week"
          disabled={weeksAgo === 0}
          onClick={() => setWeeksAgo(weeksAgo - 1)}
        >
          <Icon name="chevron-right" />
        </button>
      </div>
      <WeeklyReviewSummary
        review={review}
        weightUnit={weightUnit}
        isCurrentWeek={weeksAgo === 0}
        onOpenProgress={onOpenProgress}
        onOpenCardio={onOpenCardio}
        onOpenBody={onOpenBody}
      />
      <WeeklyReviewCollection start={review.weekStart} end={review.weekEnd} />
      {/* About today rather than the week on show, so it stays with the two latest weeks. */}
      {weeksAgo <= 1 && (
        <WeeklyReviewBlock
          workouts={workouts}
          records={records}
          goals={goals}
          today={today}
          weekStartDay={weekStartDay}
        />
      )}
    </>
  );
}

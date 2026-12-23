import { useId, type ReactNode } from 'react';
import { averagePerWeek, CONSISTENCY_WEEKS } from './consistencyWeeks';
import { Icon } from './Icon';
import { PendingValue } from './PendingValue';
import type { WeekStreak } from './types';
import { weekStreakStat } from './weekStreak';

/**
 * The weekly streak, training days and the weekly average, above a training calendar. Without a
 * streak to show, the other two stand alone.
 */
export function ConsistencyStats({
  streak,
  streakPending = false,
  trainingDays,
  weeks = CONSISTENCY_WEEKS,
}: {
  streak: WeekStreak | null | undefined;
  /** The streak is still on its way, rather than missing. */
  streakPending?: boolean;
  /** Null while the workouts it counts are still on their way. */
  trainingDays: number | null;
  /** Weeks the average covers: fewer than twelve while training started recently. */
  weeks?: number;
}) {
  const shown = weekStreakStat(streak);
  return (
    <div className="consistency-stats">
      {(shown || streakPending) && (
        <div>
          <span>{shown?.label ?? 'Streak'}</span>
          <b>
            {shown ? (
              <>
                {shown.weeks} <small>weeks</small>
              </>
            ) : (
              <PendingValue />
            )}
          </b>
        </div>
      )}
      <div>
        <span>Training days</span>
        <b>{trainingDays ?? <PendingValue />}</b>
      </div>
      <div>
        <span>Avg / week</span>
        <b>{trainingDays === null ? <PendingValue /> : averagePerWeek(trainingDays, weeks)}</b>
      </div>
    </div>
  );
}

/** A profile's training calendar, under its totals. Home's is the calendar side of WeekCard. */
export function ConsistencyCard({
  streak,
  trainingDays,
  weeks,
  children,
  onOpenSplits,
}: {
  streak: WeekStreak | null | undefined;
  trainingDays: number | null;
  weeks?: number;
  children: ReactNode;
  onOpenSplits?: () => void;
}) {
  const titleId = useId();
  return (
    <section className="calendar-panel pulse-card" aria-labelledby={titleId}>
      <header className="pulse-card-header">
        <h2 id={titleId}>Consistency</h2>
        <div className="consistency-header-actions">
          <span>Last 12 weeks</span>
          {onOpenSplits && (
            <button type="button" className="pulse-button link small" onClick={onOpenSplits}>
              My splits <Icon name="chevron-right" />
            </button>
          )}
        </div>
      </header>
      <ConsistencyStats streak={streak} trainingDays={trainingDays} weeks={weeks} />
      {children}
    </section>
  );
}

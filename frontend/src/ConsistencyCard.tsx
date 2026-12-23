import { useId, type ReactNode } from 'react';
import { averagePerWeek, CONSISTENCY_WEEKS } from './consistencyWeeks';
import { Icon } from './Icon';
import { PendingValue } from './PendingValue';

/** Streak, training days and the weekly average, above a training calendar. */
export function ConsistencyStats({
  streak,
  trainingDays,
  failed = false,
  weeks = CONSISTENCY_WEEKS,
}: {
  streak: number;
  /** Null while the workouts it counts are still on their way, or if they `failed` to load. */
  trainingDays: number | null;
  failed?: boolean;
  /** Weeks the average covers: fewer than twelve while training started recently. */
  weeks?: number;
}) {
  return (
    <div className="consistency-stats">
      <div>
        <span>Streak</span>
        <b>
          {streak} {streak === 1 ? 'day' : 'days'}
        </b>
      </div>
      <div>
        <span>Training days</span>
        <b>{trainingDays ?? <PendingValue failed={failed} />}</b>
      </div>
      <div>
        <span>Avg / week</span>
        <b>
          {trainingDays === null ? (
            <PendingValue failed={failed} />
          ) : (
            averagePerWeek(trainingDays, weeks)
          )}
        </b>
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
  streak: number;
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

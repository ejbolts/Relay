import { useId, type ReactNode } from 'react';
import { averagePerWeek, CONSISTENCY_WEEKS } from './consistencyWeeks';
import { HelpPopup } from './HelpPopup';
import { Icon } from './Icon';
import { PendingValue } from './PendingValue';
import type { WeekStreak } from './types';
import { WEEK_STREAK_RULE, weekStreakStat } from './weekStreak';

/** The weekly streak (once there is one), training days and average, above a training calendar. */
export function ConsistencyStats({
  streak,
  own,
  trainingDays,
  failed = false,
  weeks = CONSISTENCY_WEEKS,
}: {
  streak: WeekStreak | null | undefined;
  /** Your own streak says what counts, behind a "?". */
  own: boolean;
  /** Null while the workouts it counts are still on their way, or if they `failed` to load. */
  trainingDays: number | null;
  failed?: boolean;
  /** Weeks the average covers: fewer than twelve while training started recently. */
  weeks?: number;
}) {
  const shown = weekStreakStat(streak);
  return (
    <div className="consistency-stats">
      {shown && (
        <div>
          <span>
            {shown.label}
            {own && (
              <HelpPopup title="Weekly streak">
                <p>{WEEK_STREAK_RULE}</p>
              </HelpPopup>
            )}
          </span>
          <b>
            {shown.weeks} <small>weeks</small>
          </b>
          {shown.best !== null && <small>Best {shown.best}</small>}
        </div>
      )}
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
  own,
  trainingDays,
  weeks,
  children,
  onOpenSplits,
}: {
  streak: WeekStreak | null | undefined;
  own: boolean;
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
      <ConsistencyStats streak={streak} own={own} trainingDays={trainingDays} weeks={weeks} />
      {children}
    </section>
  );
}

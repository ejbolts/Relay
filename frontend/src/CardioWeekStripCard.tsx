import type { CardioWeekStrip } from './cardioLibrary';
import { zoneMinutes } from './cardioZones';
import { Icon } from './Icon';
import { PendingValue } from './PendingValue';

/**
 * "Cardio this week" at the top of Sessions. Without its figures it already stands in full, so
 * the calendar below does not move when they arrive.
 */
export function CardioWeekStripCard({
  strip,
  failed = false,
  onLog,
  onTrend,
  onSetZones,
}: {
  /** Null while the figures load, or when they could not be. */
  strip: CardioWeekStrip | null;
  failed?: boolean;
  onLog?: () => void;
  onTrend?: () => void;
  /** Opens the zones that decide how many minutes count. */
  onSetZones?: () => void;
}) {
  const goal = strip?.zone2;
  return (
    <section className="pulse-card cardio-week-strip" aria-labelledby="cardio-week-strip-title">
      <div className="cardio-week-strip-head">
        <div>
          <h2 id="cardio-week-strip-title">Cardio this week</h2>
          <p className="cardio-week-strip-value">
            <strong className="num">
              {strip ? strip.minutes : <PendingValue failed={failed} />}
            </strong>{' '}
            <small>
              min
              {strip && (
                <>
                  {' · '}
                  <span>
                    {strip.sessions} {strip.sessions === 1 ? 'session' : 'sessions'}
                  </span>
                </>
              )}
            </small>
          </p>
        </div>
        <button type="button" className="pulse-button primary small" onClick={onLog}>
          <Icon name="plus" />
          Log cardio
        </button>
      </div>
      {(goal || !strip) && (
        <div className="cardio-week-strip-goal">
          <span>Zone 2</span>
          <b className="num">
            {goal ? (
              `${zoneMinutes({ ...goal, zones_set: strip.zonesSet })} / ${goal.goal_minutes} min`
            ) : (
              <PendingValue wide failed={failed} />
            )}
          </b>
          {goal && strip.zonesSet && (
            <span
              className={`cardio-week-strip-meter${goal.complete ? ' complete' : ''}`}
              role="meter"
              aria-label="Zone 2 minutes this week"
              aria-valuemin={0}
              aria-valuemax={goal.goal_minutes}
              aria-valuenow={Math.min(goal.completed_minutes, goal.goal_minutes)}
            >
              <i
                style={{
                  width: `${Math.min(100, (goal.completed_minutes / Math.max(goal.goal_minutes, 1)) * 100)}%`,
                }}
              />
            </span>
          )}
          {goal && !strip.zonesSet && (
            <button
              type="button"
              className="pulse-button link small"
              aria-label="Set heart-rate zones"
              onClick={onSetZones}
            >
              Set zones
            </button>
          )}
        </div>
      )}
      <button type="button" className="cardio-week-strip-trend" onClick={onTrend}>
        Cardio trend
        <Icon name="chevron-right" />
      </button>
    </section>
  );
}

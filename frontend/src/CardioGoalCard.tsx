import type { CSSProperties } from 'react';
import { cardioGoalStatus, trackedCardioGoals } from './cardioZones';
import { missingFigures, type MissingRead } from './homePendingReads';
import { Meter } from './PulseCharts';
import type { CardioGoalCardSettings } from './homeLayout';
import type { CardioGoalWeek } from './types';
import { WholeParts } from './WholeParts';
import './cardioZones.css';

/** A fluid ring fills its cell; its viewBox keeps the stroke proportional. */
function Ring({
  goal,
  size,
  fluid = false,
}: {
  goal: CardioGoalWeek;
  size: number;
  fluid?: boolean;
}) {
  const radius = (size - 8) / 2;
  const circumference = 2 * Math.PI * radius;
  const ratio = goal.goal_minutes ? Math.min(1, goal.completed_minutes / goal.goal_minutes) : 0;
  return (
    <svg
      className={`cardio-goal-ring${goal.complete ? ' complete' : ''}`}
      width={fluid ? undefined : size}
      height={fluid ? undefined : size}
      viewBox={`0 0 ${size} ${size}`}
      role="meter"
      aria-label={`Zone ${goal.zone} minutes this week`}
      aria-valuemin={0}
      aria-valuemax={goal.goal_minutes}
      aria-valuenow={goal.completed_minutes}
    >
      <circle cx={size / 2} cy={size / 2} r={radius} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        strokeDasharray={`${circumference * ratio} ${circumference}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
    </svg>
  );
}

export function CardioGoalCard({
  goals,
  settings,
  daysLeft,
  missing = null,
  onOpen,
}: {
  goals: CardioGoalWeek[];
  settings: CardioGoalCardSettings;
  daysLeft: number | null;
  /** Set while the goals are still on their way, or could not be loaded. */
  missing?: MissingRead | null;
  onOpen: () => void;
}) {
  const tracked = trackedCardioGoals(goals, settings);
  const single = tracked.length === 1 ? tracked[0] : null;
  const title = single ? `Zone ${single.zone} cardio` : 'Cardio zone goals';
  if (missing && !goals.length)
    return (
      <button type="button" className="pulse-card pulse-mini cardio-goal-card" onClick={onOpen}>
        <span>{title}</span>
        <p>{missingFigures(missing, 'cardio goals')}</p>
      </button>
    );
  return (
    <button
      type="button"
      className={`pulse-card pulse-mini cardio-goal-card is-${settings.style}`}
      onClick={onOpen}
    >
      <span>{title}</span>
      {settings.style === 'list' ? (
        tracked.map((goal) => (
          <span className={`home-cardio-goal${goal.complete ? ' complete' : ''}`} key={goal.zone}>
            <b>Zone {goal.zone}</b>{' '}
            <small>
              {goal.completed_minutes} / {goal.goal_minutes} min
            </small>
          </span>
        ))
      ) : settings.style === 'ring' ? (
        single ? (
          <span className="cardio-goal-ring-single">
            <span className="cardio-goal-ring-value">
              <Ring goal={single} size={64} />
              <strong>{single.completed_minutes}</strong>
            </span>
            <small>of {single.goal_minutes} min</small>
          </span>
        ) : (
          <span
            className="cardio-goal-rings"
            style={
              {
                '--ring-count': tracked.length,
                // Compact cards balance rows: 4 as 2 × 2, 5 as 3 + 2.
                '--ring-columns':
                  tracked.length <= 3 ? tracked.length : Math.ceil(tracked.length / 2),
              } as CSSProperties
            }
          >
            {tracked.map((goal) => (
              <span key={goal.zone}>
                <span className="cardio-goal-ring-value">
                  <Ring goal={goal} size={64} fluid />
                  <b>Z{goal.zone}</b>
                </span>
                <small>
                  {goal.completed_minutes}/{goal.goal_minutes}
                </small>
              </span>
            ))}
          </span>
        )
      ) : single ? (
        <>
          <strong>
            {single.completed_minutes}
            <small> / {single.goal_minutes} min</small>
          </strong>
          <Meter
            value={single.completed_minutes}
            max={single.goal_minutes}
            label={`Zone ${single.zone} minutes this week`}
          />
        </>
      ) : (
        tracked.map((goal) => (
          <span className="cardio-goal-bar" key={goal.zone}>
            <span className={`home-cardio-goal${goal.complete ? ' complete' : ''}`}>
              <b>Zone {goal.zone}</b>{' '}
              <small>
                {goal.completed_minutes} / {goal.goal_minutes} min
              </small>
            </span>
            <Meter
              value={goal.completed_minutes}
              max={goal.goal_minutes}
              label={`Zone ${goal.zone} minutes this week`}
            />
          </span>
        ))
      )}
      <p>
        <WholeParts text={cardioGoalStatus(tracked, daysLeft)} />
      </p>
    </button>
  );
}

import type { CSSProperties } from 'react';
import { Icon } from './Icon';
import { PopupDialog } from './PopupDialog';
import { atPlannedMinimum, canPlanMore, planFewer, planMore, plannedMinutes } from './splitEditing';
import {
  contributorShare,
  splitRowContributors,
  volumeRowGap,
  volumeRowValue,
  type VolumeRow,
} from './splitTargets';
import type { RoutineDay, RoutineMovement } from './types';
import './splitVolume.css';

/**
 * A weekly volume row of the split editor: its planned total against the weekly goal, and the
 * planned exercises that make it up, with steppers to change their sets (or cardio minutes).
 */
export function SplitMuscleSheet({
  row,
  days,
  dayName,
  dayColour,
  onPlan,
  onShow,
  onClose,
}: {
  row: VolumeRow;
  /** The split's days, with the library's latest muscle credits. */
  days: RoutineDay[];
  dayName: (day: number) => string;
  dayColour: (day: number) => string;
  /** Changes one planned exercise, such as `planMore` for one more set. */
  onPlan: (
    day: number,
    movement: number,
    change: (movement: RoutineMovement) => RoutineMovement | null,
  ) => void;
  /** Closes the sheet and shows the contributing exercises in the split. */
  onShow: () => void;
  onClose: () => void;
}) {
  const contributors = splitRowContributors(days, row.key);
  const gap = volumeRowGap(row);
  const cardio = row.unit === 'min';
  const scale = (row.goal ?? row.value) * 1.6 || 1;
  const unit = cardio ? 'min' : 'sets';
  return (
    <PopupDialog
      variant="sheet"
      title={row.name}
      className="split-muscle-sheet"
      onClose={onClose}
      actions={
        contributors.length > 0 && (
          <button type="button" className="popup-primary-action" onClick={onShow}>
            Show in split
          </button>
        )
      }
    >
      <div className="split-muscle-body">
        <p className="split-muscle-total">
          <strong>{volumeRowValue(row)}</strong>
          <span>{row.goal != null ? `/ ${row.goal} ${unit} a week` : `${unit} a week`}</span>
          {gap && <span className={`split-muscle-gap is-${row.status}`}>{gap}</span>}
        </p>
        <span
          className="split-volume-track split-muscle-track"
          aria-hidden="true"
          style={
            {
              '--fill': `${Math.min(100, (row.value / scale) * 100)}%`,
              '--goal': `${((row.goal ?? 0) / scale) * 100}%`,
            } as CSSProperties
          }
        >
          <span className={`split-volume-fill is-${row.status ?? 'none'}`} />
          {row.goal != null && <span className="split-volume-goal" />}
        </span>
        {contributors.length ? (
          <ul className="split-muscle-list" aria-label="Exercises">
            {contributors.map((contributor) => {
              const movement = days[contributor.day].movements[contributor.movement];
              const name = movement.exercise.name;
              const target = `day ${contributor.day + 1}`;
              const share = contributorShare(row, contributor.weekly);
              const change = (step: (movement: RoutineMovement) => RoutineMovement | null) =>
                onPlan(contributor.day, contributor.movement, step);
              return (
                <li key={`${contributor.day}-${contributor.movement}`}>
                  <span className="split-muscle-exercise">
                    <strong>{name}</strong>
                    <small>
                      <i aria-hidden="true" style={{ background: dayColour(contributor.day) }} />
                      Day {contributor.day + 1} · {dayName(contributor.day)}
                    </small>
                  </span>
                  <span className="split-muscle-share">
                    <span aria-hidden="true">{share}</span>
                    <span className="sr-only">
                      , {share.slice(1)}
                      {cardio ? '' : ' sets'} a week
                    </span>
                  </span>
                  <span className="split-muscle-stepper">
                    <button
                      type="button"
                      aria-label={
                        cardio
                          ? `5 fewer minutes of ${name} on ${target}`
                          : `One fewer set of ${name} on ${target}`
                      }
                      disabled={atPlannedMinimum(movement)}
                      onClick={() => change(planFewer)}
                    >
                      <Icon name="minus" />
                    </button>
                    <output>
                      {cardio ? `${plannedMinutes(movement)} min` : movement.sets.length}
                    </output>
                    <button
                      type="button"
                      aria-label={
                        cardio
                          ? `5 more minutes of ${name} on ${target}`
                          : `One more set of ${name} on ${target}`
                      }
                      disabled={!canPlanMore(movement)}
                      onClick={() => change(planMore)}
                    >
                      <Icon name="plus" />
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="split-muscle-empty">
            {cardio ? 'No cardio in this split yet.' : 'No exercises in this split train it yet.'}
          </p>
        )}
      </div>
    </PopupDialog>
  );
}

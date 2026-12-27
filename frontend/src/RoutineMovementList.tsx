import { Fragment, useEffect, useRef, useState } from 'react';
import { ExerciseIcon } from './ExerciseIcon';
import { ExerciseMuscleHelp } from './ExerciseMuscleHelp';
import { Icon } from './Icon';
import { leavesMenu } from './menuDismiss';
import { showWholeMenu } from './menuInView';
import { useBackLayer } from './overlayBack';
import { RoutineExerciseSearch } from './RoutineExerciseSearch';
import { REP_RANGE_PRESETS, repRangeFromKey, repRangeKey, repRangeLabel } from './repProgression';
import {
  atPlannedMinimum,
  canPlanMore,
  MAX_PLANNED_EXERCISES,
  movePlannedExercise,
  newRoutineMovement,
  planFewer,
  planMore,
  plannedMinutes,
  swapPlannedExercise,
} from './splitEditing';
import { exerciseMuscleParts, movementRowValue } from './splitTargets';
import type { Exercise, RoutineMovement } from './types';

/** An exercise's muscles, the selected row's first. A line breaks between them, never inside one. */
function MuscleLine({ lead, rest }: { lead: string | null; rest: string }) {
  const muscles = [lead, ...rest.split(' · ')].filter(Boolean);
  return (
    <small>
      {muscles.map((muscle, index) => (
        <Fragment key={muscle}>
          {index > 0 && ' '}
          <span>
            {lead && index === 0 ? <b className="routine-exercise-lead">{muscle}</b> : muscle}
            {index < muscles.length - 1 && ' ·'}
          </span>
        </Fragment>
      ))}
    </small>
  );
}

/**
 * Planned exercises with set (or cardio minute) steppers and a search to add more, shared by
 * split days and workout types. Each exercise is a card like the logger's: its icon and number,
 * its name (which picks another exercise) and a ⋮ menu that moves or removes it.
 */
export function RoutineMovementList({
  movements,
  exercises,
  target,
  fieldLabel,
  latest = (exercise) => exercise,
  canAdd = true,
  highlight = null,
  onChange,
}: {
  movements: RoutineMovement[];
  exercises: Exercise[];
  /** What the exercises belong to in labels, such as "day 2" or "Push". */
  target: string;
  /** The accessible name of an exercise's picker, such as "Day 2 exercise 1". */
  fieldLabel: (index: number) => string;
  /** The library's latest copy of an exercise, for up-to-date muscle credits. */
  latest?: (exercise: Exercise) => Exercise;
  canAdd?: boolean;
  /** A weekly volume row (a muscle or cardio): its exercises stand out and the rest fade. */
  highlight?: string | null;
  onChange: (movements: RoutineMovement[]) => void;
}) {
  function movement(index: number, change: (item: RoutineMovement) => RoutineMovement | null) {
    onChange(
      movements.flatMap((item, i) => {
        if (i !== index) return [item];
        const next = change(item);
        return next ? [next] : [];
      }),
    );
  }
  return (
    <>
      {movements.map((m, mi) => {
        const cardio = m.exercise.kind === 'cardio';
        const minutes = plannedMinutes(m);
        const atMinimum = atPlannedMinimum(m);
        const name = m.exercise.name;
        const credited = latest(m.exercise);
        const muscles = exerciseMuscleParts(credited, highlight);
        const hit = !!highlight && movementRowValue({ ...m, exercise: credited }, highlight) > 0;
        return (
          <div
            className={[
              'routine-exercise-row',
              'routine-exercise-card',
              hit && 'is-contributor',
              highlight && !hit && 'is-faded',
            ]
              .filter(Boolean)
              .join(' ')}
            key={`${mi}-${m.exercise_id}`}
          >
            <header className="routine-exercise-head">
              <ExerciseIcon exercise={m.exercise} number={mi + 1} />
              <div className="routine-exercise-main">
                <select
                  className="routine-exercise-name"
                  aria-label={fieldLabel(mi)}
                  value={m.exercise_id}
                  onChange={(event) => {
                    const exercise = exercises.find((e) => e.id === event.target.value)!;
                    movement(mi, (current) => swapPlannedExercise(current, exercise));
                  }}
                >
                  {[m.exercise, ...exercises.filter((e) => e.id !== m.exercise_id)].map((e) => (
                    <option value={e.id} key={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                <span className="routine-exercise-card-name" aria-hidden="true">
                  {name}
                </span>
                <div className="routine-exercise-detail">
                  <MuscleLine {...muscles} />
                  <div className="routine-exercise-actions">
                    <ExerciseMuscleHelp exercise={m.exercise} />
                    <PlannedExerciseMenu
                      name={name}
                      target={target}
                      canMoveEarlier={mi > 0}
                      canMoveLater={mi < movements.length - 1}
                      onMove={(direction) =>
                        onChange(movePlannedExercise(movements, mi, direction))
                      }
                      onRemove={() => movement(mi, () => null)}
                    />
                  </div>
                </div>
              </div>
            </header>
            <div className="routine-exercise-plan">
              {!cardio && (
                <label className="routine-rep-range">
                  Reps
                  <select
                    aria-label={`Rep range for ${name} on ${target}`}
                    value={repRangeKey(m.rep_range)}
                    onChange={(event) =>
                      movement(mi, (current) => ({
                        ...current,
                        rep_range: repRangeFromKey(event.target.value),
                      }))
                    }
                  >
                    <option value="">Any</option>
                    {[
                      ...REP_RANGE_PRESETS,
                      // A range saved elsewhere that is not one of the usual choices.
                      ...(m.rep_range &&
                      !REP_RANGE_PRESETS.some(
                        (range) => repRangeKey(range) === repRangeKey(m.rep_range),
                      )
                        ? [m.rep_range]
                        : []),
                    ].map((range) => (
                      <option key={repRangeKey(range)} value={repRangeKey(range)}>
                        {repRangeLabel(range)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="routine-stepper">
                <button
                  type="button"
                  aria-label={
                    atMinimum
                      ? `Remove ${name} from ${target}`
                      : cardio
                        ? `5 fewer minutes of ${name} on ${target}`
                        : `One fewer set of ${name} on ${target}`
                  }
                  onClick={() => movement(mi, planFewer)}
                >
                  <Icon name="minus" />
                </button>
                <output>{cardio ? `${minutes} min` : m.sets.length}</output>
                <button
                  type="button"
                  aria-label={
                    cardio
                      ? `5 more minutes of ${name} on ${target}`
                      : `One more set of ${name} on ${target}`
                  }
                  disabled={!canPlanMore(m)}
                  onClick={() => movement(mi, planMore)}
                >
                  <Icon name="plus" />
                </button>
              </div>
            </div>
          </div>
        );
      })}
      {canAdd && (
        <RoutineExerciseSearch
          target={target}
          label="Add exercise"
          exercises={exercises}
          disabled={movements.length >= MAX_PLANNED_EXERCISES || exercises.length === 0}
          onAdd={(exercise) => onChange([...movements, newRoutineMovement(exercise)])}
        />
      )}
    </>
  );
}

/**
 * A planned exercise's ⋮ menu, laid out like the logger's. Choosing an action closes it, as do a
 * tap outside and Escape.
 */
function PlannedExerciseMenu({
  name,
  target,
  canMoveEarlier,
  canMoveLater,
  onMove,
  onRemove,
}: {
  name: string;
  target: string;
  canMoveEarlier: boolean;
  canMoveLater: boolean;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (leavesMenu(root.current, event)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      root.current?.querySelector('summary')?.focus();
    };
    showWholeMenu(root.current?.querySelector('.app-menu'));
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  useBackLayer(open, () => setOpen(false), root);

  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  return (
    <details ref={root} className="movement-overflow routine-exercise-menu" open={open}>
      {/* The summary toggles the state itself, so React owns whether the menu is open. */}
      <summary
        aria-label={`Actions for ${name} on ${target}`}
        onClick={(event) => {
          event.preventDefault();
          setOpen((current) => !current);
        }}
      >
        ⋮
      </summary>
      {open && (
        <div className="app-menu movement-overflow-menu">
          <button
            type="button"
            aria-label={`Move ${name} earlier on ${target}`}
            disabled={!canMoveEarlier}
            onClick={choose(() => onMove(-1))}
          >
            <span aria-hidden="true">
              <Icon name="up" />
            </span>
            Move earlier
          </button>
          <button
            type="button"
            aria-label={`Move ${name} later on ${target}`}
            disabled={!canMoveLater}
            onClick={choose(() => onMove(1))}
          >
            <span aria-hidden="true">
              <Icon name="down" />
            </span>
            Move later
          </button>
          <button type="button" className="is-danger" onClick={choose(onRemove)}>
            <span aria-hidden="true">
              <Icon name="trash" />
            </span>
            Remove exercise
          </button>
        </div>
      )}
    </details>
  );
}

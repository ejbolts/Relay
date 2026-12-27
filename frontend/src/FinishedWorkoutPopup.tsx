import { useEffect, useState } from 'react';
import { api } from './api';
import { Icon, type IconName } from './Icon';
import { NextRewardSummary } from './NextRewardSummary';
import { closeTopOverlay } from './overlayBack';
import { PopupDialog } from './PopupDialog';
import { FinishWaitingNote } from './FinishWaitingNote';
import { RepRangeDialog } from './RepRangeDialog';
import { activeRoutineWithout } from './routineRepRange';
import { formatVolume, shortDate } from './trainingSummary';
import { formatWeight } from './weightUnits';
import { useWeightUnit } from './trainingPreferencesContext';
import { useUserSession } from './userContext';
import { useWorkoutShareReminder } from './useWorkoutShareReminder';
import type { FinishSummary } from './finishSummary';
import type { Routine } from './types';
import './weeklyReview.css';
import './finishedWorkout.css';

/** Each number keeps its unit, so a narrow tile wraps "2 h" above "22 min". */
function minutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes}\u00a0min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}\u00a0h${rest ? ` ${rest}\u00a0min` : ''}`;
}

function Delta({ value, label }: { value: number; label: string }) {
  if (!value) return null;
  return (
    <span className={`weekly-delta ${value > 0 ? 'is-good' : 'is-neutral'}`}>
      {value > 0 ? '+' : '−'}
      {label}
    </span>
  );
}

/**
 * The workout just finished, in one pop-up over Home. It is built on the device, so it opens the
 * moment the logger closes, and it points at the one or two things worth doing next. Closing it,
 * or leaving through one of its links, is the end of it.
 */
export function FinishedWorkoutPopup({
  summary,
  records = [],
  onClose,
  onOpenWorkout,
  onCompareMachines,
  onNotice,
  onShare,
  waiting = false,
  onResume,
}: {
  summary: FinishSummary;
  /** Records this workout set, known once it has synced. */
  records?: { id: string; exercise: string; detail: string }[];
  onClose: () => void;
  onOpenWorkout: () => void;
  onCompareMachines: (exerciseId: string) => void;
  onNotice: (message: string) => void;
  /** Opens the share card; available once the workout has saved. */
  onShare?: () => void;
  /** The workout has not reached the server yet. */
  waiting?: boolean;
  /** Goes back to logging the workout just finished; available once it has saved. */
  onResume?: () => void;
}) {
  const unit = useWeightUnit();
  const { user } = useUserSession();
  const [shareReminder] = useWorkoutShareReminder();
  const [machineExerciseId, setMachineExerciseId] = useState<string | null>(null);
  const [routine, setRoutine] = useState<Routine | null>(null);
  const [rangeFor, setRangeFor] = useState<FinishSummary['plateaus'][number] | null>(null);
  const [rangeSaved, setRangeSaved] = useState<string[]>([]);
  const machineChange = summary.machineChanges[0];
  const plateauIds = summary.plateaus.map((item) => item.exerciseId).join(',');

  // Comparing machines is only worth offering while their weights are not yet being compared.
  useEffect(() => {
    if (!machineChange) return;
    let cancelled = false;
    void api
      .getWeightMapping(machineChange.exerciseId)
      .then((mapping) => {
        if (!cancelled && !mapping.enabled && mapping.machines.length > 1)
          setMachineExerciseId(machineChange.exerciseId);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [machineChange]);

  // A rep range can only be set on an exercise the active split plans without one.
  useEffect(() => {
    if (!plateauIds) return;
    let cancelled = false;
    void Promise.all([api.getTrainingSplit(), api.routines.list()])
      .then(([split, routines]) => {
        if (cancelled) return;
        setRoutine(routines.find((item) => item.id === split?.routine_id) ?? null);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [plateauIds]);

  const plateau = summary.plateaus.find(
    (item) =>
      !rangeSaved.includes(item.exerciseId) && activeRoutineWithout(routine, item.exerciseId),
  );
  const steps: {
    key: string;
    icon: IconName;
    name: string;
    detail: string;
    action: string;
    run: () => void;
  }[] = [];
  if (machineChange && machineExerciseId === machineChange.exerciseId)
    steps.push({
      key: 'machines',
      icon: 'trend',
      name: machineChange.exerciseName,
      detail: 'Different machine from last time',
      action: 'Compare machines',
      run: () => onCompareMachines(machineChange.exerciseId),
    });
  if (plateau)
    steps.push({
      key: 'range',
      icon: 'up',
      name: plateau.exerciseName,
      detail: `${formatWeight(plateau.weightKg, unit)} × ${plateau.reps}, three sessions running`,
      action: 'Set rep range',
      run: () => setRangeFor(plateau),
    });

  const previous = summary.previous;
  const setChange = previous ? summary.sets - previous.sets : 0;
  const volumeChange = previous ? summary.volumeKg - previous.volumeKg : 0;

  return (
    <PopupDialog
      variant="sheet"
      kicker="WORKOUT FINISHED"
      title={summary.name}
      className="finished-workout-popup"
      onClose={onClose}
      actions={
        <>
          {shareReminder && (
            <button type="button" disabled={!onShare} onClick={onShare}>
              <Icon name="share" />
              Share
            </button>
          )}
          {/* Closes as × does, so the sheet slides away. */}
          <button type="button" className="popup-primary-action" onClick={() => closeTopOverlay()}>
            Done
          </button>
        </>
      }
    >
      <div className="finished-workout-body">
        <div>
          <dl className="weekly-review-stats">
            <div>
              <dt>Time</dt>
              <dd>{summary.durationMinutes ? minutesLabel(summary.durationMinutes) : '–'}</dd>
            </div>
            <div>
              <dt>Sets</dt>
              <dd>
                {summary.sets || '–'}
                <Delta value={setChange} label={String(Math.abs(setChange))} />
              </dd>
            </div>
            <div>
              <dt>Volume</dt>
              <dd>
                {summary.volumeKg > 0 ? formatVolume(summary.volumeKg, unit) : '–'}
                <Delta value={volumeChange} label={formatVolume(Math.abs(volumeChange), unit)} />
              </dd>
            </div>
          </dl>
          {previous && (setChange !== 0 || volumeChange !== 0) && (
            <p className="finished-workout-compared">
              Compared with {shortDate(previous.workoutDate)}
            </p>
          )}
        </div>
        {records.length > 0 && (
          <ul className="finished-workout-records" aria-label="New records">
            {records.map((record) => (
              <li key={record.id}>
                <span aria-hidden="true">
                  <Icon name="trophy" />
                </span>
                <strong>{record.exercise}</strong>
                <small>{record.detail}</small>
              </li>
            ))}
          </ul>
        )}
        {steps.length > 0 && (
          <ul className="finished-workout-steps">
            {steps.map((step) => (
              <li key={step.key}>
                <button type="button" onClick={step.run}>
                  <span className="finished-workout-step-icon" aria-hidden="true">
                    <Icon name={step.icon} />
                  </span>
                  <span className="finished-workout-step-copy">
                    <strong>{step.name}</strong>
                    <small>{step.detail}</small>
                    <span className="finished-workout-step-action">{step.action}</span>
                  </span>
                  <Icon name="chevron-right" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {summary.nextReward && user && !records.length && !steps.length && (
          <div className="next-reward">
            <NextRewardSummary user={user} next={summary.nextReward} />
          </div>
        )}
        <div className="finished-workout-links">
          <button type="button" className="pulse-button link small" onClick={onOpenWorkout}>
            View workout
          </button>
          <button
            type="button"
            className="pulse-button link small"
            disabled={!onResume}
            onClick={onResume}
          >
            Resume workout
          </button>
        </div>
        {waiting && <FinishWaitingNote share={shareReminder} />}
      </div>
      {rangeFor && routine && (
        <RepRangeDialog
          exerciseId={rangeFor.exerciseId}
          exerciseName={rangeFor.exerciseName}
          reps={rangeFor.reps}
          routine={routine}
          onClose={() => setRangeFor(null)}
          onSaved={(saved) => {
            setRoutine(saved);
            setRangeSaved((current) => [...current, rangeFor.exerciseId]);
            setRangeFor(null);
            onNotice('Rep range saved.');
          }}
        />
      )}
    </PopupDialog>
  );
}

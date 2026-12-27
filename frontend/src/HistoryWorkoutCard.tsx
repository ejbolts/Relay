import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { MachineSettingsSummary } from './MachineSettingsEditor';
import { useWeightUnit } from './trainingPreferencesContext';
import { HistorySetTable } from './HistorySetTable';
import type { MachinePhoto, PersonalRecord, TrackedSet, TrackedWorkout } from './types';
import { InlineConfirmButton } from './InlineConfirmButton';
import { BorderLossDialog } from './BorderLossDialog';
import { hasLoss } from './borderImpact';
import { useBorderImpact } from './useBorderImpact';
import { extraRepsText, hasExtraReps } from './extraReps';
import { setKindOf } from './setFieldValues';
import { Icon } from './Icon';
import { WorkoutShareCard } from './lazyScreens';
import { WorkoutPhotoEditor, WorkoutPhotos } from './WorkoutPhotos';
import { useWorkoutPhotos } from './workoutPhotoState';
import { WorkoutShareMenu } from './WorkoutShareMenu';
import {
  formatListVolume,
  setLabel,
  shortDate,
  strengthSets,
  topWorkingSet,
  workoutDisplayName,
  workoutVolumeKg,
} from './trainingSummary';
import { formatMinutesDuration, formatSeconds } from './utils';
import { SharedSetList } from './SharedWorkoutDetail';
import { sharedSetCount } from './sharedProfileDisplay';
import { useUserSession } from './userContext';
import { recordTypeLabel } from './recordLabels';
import { bodyweightContext, loadKind, loadRatio, type LoadKind } from './relativeStrength';
import { isAllTimeRecord, recordBadgeLabel, recordScopeLabel } from './recordScope';
import { setResult } from './historySetFormat';
import { canResumeWorkout } from './workoutResume';
import { TrainedWithPill } from './TrainedWithPill';
import { WholeParts } from './WholeParts';
import { MachinePhotoDetail } from './MachinePhotoDetail';
import { RepeatWorkoutButton } from './RepeatWorkoutButton';

export function HistoryWorkoutCard({
  bodyweight = null,
  detailsOnly = false,
  shared = false,
  linked = false,
  workout,
  open,
  summaryRef,
  targetExerciseId,
  targetMovementId = null,
  targetExerciseRef,
  categoryColor,
  records,
  personalRecords,
  activeWorkout,
  expandedPhoto,
  onExpandPhoto,
  onFilterMachine,
  machineFilterId = null,
  showYear = false,
  onToggle,
  onOpenExercise,
  onRepeat,
  repeatStarting,
  onOpenCurrentWorkout,
  onResume,
  onEdit,
  onDelete,
  onPhotosChange,
  discussion = null,
}: {
  bodyweight?: number | null;
  detailsOnly?: boolean;
  /** A profile's read-only session: totals, records and each exercise's sets laid out to read. */
  shared?: boolean;
  /** The workout a profile was opened at, outlined briefly. */
  linked?: boolean;
  workout: TrackedWorkout;
  open: boolean;
  summaryRef: RefObject<HTMLButtonElement | null> | null;
  targetExerciseId: string | null;
  targetMovementId?: string | null;
  targetExerciseRef: RefObject<HTMLDivElement | null>;
  categoryColor: string;
  records: number;
  personalRecords: PersonalRecord[];
  activeWorkout: boolean;
  expandedPhoto: MachinePhoto | null;
  onExpandPhoto: (photo: MachinePhoto | null) => void;
  /** Lists only workouts that pinned this machine. Omitted for shared, read-only history. */
  onFilterMachine?: (photo: MachinePhoto, exerciseName: string) => void;
  machineFilterId?: string | null;
  /** Machine history can span years, so its dates include the year. */
  showYear?: boolean;
  onToggle: () => void;
  /** Omitted for another member's shared workout, which is read-only. */
  onOpenExercise?: (exerciseId: string) => void;
  /** Starts a new workout with this one's exercises. */
  onRepeat?: () => void;
  /** Repeat was pressed and waits for the latest training. */
  repeatStarting?: boolean;
  /** Opens the workout in progress, which Repeat offers while there is one. */
  onOpenCurrentWorkout?: () => void;
  onResume?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Given for your own saved workout: its photos were added to or removed. */
  onPhotosChange?: () => void;
  /** A profile workout's reaction and comment buttons, under its summary. */
  discussion?: ReactNode;
}) {
  const weightUnit = useWeightUnit();
  const viewerId = useUserSession().user?.id ?? null;
  const [shareOpen, setShareOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLElement>(null);
  const tapped = useRef(false);
  useLayoutEffect(() => {
    if (!tapped.current) return;
    tapped.current = false;
    // Closing this session, or a longer one above that closes as this one opens, can leave the
    // summary you tapped above the screen.
    const summary = card.current?.querySelector('.history-card-summary');
    if (summary && summary.getBoundingClientRect().top < 0)
      summary.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [open]);
  const {
    loss,
    pending: checkingLoss,
    failed: checkFailed,
    retry: retryCheck,
  } = useBorderImpact(confirmingDelete ? workout.id : null);
  // Once the check finds borders or badges at stake, a popup shows them in place of the confirm.
  const borderLoss = confirmingDelete && loss && hasLoss(loss) ? loss : null;
  const [photos, setPhotos] = useWorkoutPhotos(workout);
  // Resume continues today's session; an older workout is changed with Edit.
  const resumable = !activeWorkout && canResumeWorkout(workout);
  const photoSubject = shared ? workoutDisplayName(workout) : `Your ${workoutDisplayName(workout)}`;
  const completedWorkoutSets = workout.movements
    .flatMap((movement) => movement.sets)
    .filter((item) => item.completed);
  // A cardio entry is not a set: cardio-only rows show their time and distance instead.
  const workingSetCount = strengthSets(workout).length;
  const totalVolume = workoutVolumeKg(workout);
  const totalDistance = completedWorkoutSets.reduce(
    (total, item) => total + (item.distance_km ?? 0),
    0,
  );
  // One exercise with a bodyweight ratio or a record gives every exercise that column, so the
  // tables of a workout line up.
  const ratioColumn =
    open &&
    workout.movements.some((movement) => {
      const kind = loadKind(movement.exercise);
      return movement.sets.some(
        (item) =>
          item.completed &&
          loadRatio(kind, item.weight_kg, item.bodyweight_kg ?? bodyweight) !== null,
      );
    });
  const recordColumn =
    open &&
    completedWorkoutSets.some((item) =>
      personalRecords.some((record) => record.set_id === item.id),
    );
  const meta = [
    showYear
      ? `${shortDate(workout.workout_date)} ${workout.workout_date.slice(0, 4)}`
      : shortDate(workout.workout_date),
    workout.duration_minutes ? formatMinutesDuration(workout.duration_minutes) : null,
    workingSetCount ? `${workingSetCount} ${workingSetCount === 1 ? 'set' : 'sets'}` : null,
  ].filter(Boolean);
  // Exercises planned but never done are listed by name only, not as empty tables.
  const skipped = workout.movements.filter(
    (movement) => !movement.notes && !movement.sets.some((item) => item.completed),
  );
  const movements = open
    ? workout.movements.map((movement) => {
        if (skipped.includes(movement)) return null;
        const targeted = targetMovementId
          ? targetMovementId === movement.id
          : targetExerciseId === movement.exercise.id;
        const best = topWorkingSet(movement.sets, loadKind(movement.exercise));
        return (
          <div
            ref={targeted ? targetExerciseRef : null}
            className={`history-movement ${targeted ? 'targeted-exercise' : ''}`}
            key={movement.id}
            tabIndex={targeted ? -1 : undefined}
          >
            <div className="history-movement-header">
              {onOpenExercise ? (
                <button
                  type="button"
                  className="history-exercise-link"
                  onClick={() => onOpenExercise(movement.exercise.id)}
                >
                  {movement.exercise.name}
                  <Icon name="chevron-right" />
                </button>
              ) : (
                <strong className="history-exercise-name">{movement.exercise.name}</strong>
              )}
              {shared ? (
                <span className="num">{sharedSetCount(movement.sets)}</span>
              ) : (
                best && <span className="num">Top {setLabel(best, weightUnit)}</span>
              )}
            </div>
            {movement.machine_photos.length > 0 && (
              <>
                <div className="history-machine-photos">
                  {movement.machine_photos.map((photo) => (
                    <button
                      type="button"
                      key={photo.id}
                      onClick={() => onExpandPhoto(expandedPhoto?.id === photo.id ? null : photo)}
                      aria-label={`${expandedPhoto?.id === photo.id ? 'Collapse' : 'Expand'} ${photo.caption}`}
                      aria-expanded={expandedPhoto?.id === photo.id}
                    >
                      <span className="history-photo-image">
                        <img src={photo.thumbnail_url} alt={photo.caption} loading="lazy" />
                        <svg
                          className="history-photo-expand-icon"
                          viewBox="0 0 20 20"
                          aria-hidden="true"
                        >
                          <path d="M7 3H3v4M13 3h4v4M7 17H3v-4M13 17h4v-4" />
                        </svg>
                      </span>
                      <span className="history-photo-caption">{photo.caption}</span>
                    </button>
                  ))}
                </div>
                {expandedPhoto &&
                  movement.machine_photos.some((photo) => photo.id === expandedPhoto.id) && (
                    <MachinePhotoDetail
                      photo={expandedPhoto}
                      onClose={() => onExpandPhoto(null)}
                      onShowHistory={
                        onFilterMachine && expandedPhoto.id !== machineFilterId
                          ? () => onFilterMachine(expandedPhoto, movement.exercise.name)
                          : undefined
                      }
                    />
                  )}
              </>
            )}
            <MachineSettingsSummary settings={movement.machine_settings} />
            {shared ? (
              <SharedSetList
                sets={movement.sets}
                personalRecords={personalRecords}
                machinePhotos={movement.machine_photos}
                formatSet={(item) => setResult(item, weightUnit, movement.exercise.name)}
                loadKind={loadKind(movement.exercise)}
                describeRecord={(record) =>
                  `${recordScopeLabel(record)} ${recordTypeLabel(record)}`
                }
              />
            ) : (
              <>
                <HistorySetTable
                  bodyweight={bodyweight}
                  sets={movement.sets.filter((item) => item.completed)}
                  personalRecords={personalRecords}
                  machinePhotos={movement.machine_photos}
                  ratioColumn={ratioColumn}
                  recordColumn={recordColumn}
                  loadKind={loadKind(movement.exercise)}
                  formatSet={(item) => setResult(item, weightUnit, movement.exercise.name)}
                  recordLabel={recordTypeLabel}
                />
                {/* A completed set's note sits under its row in the table. */}
                {movement.sets
                  .filter((item) => item.notes && !item.completed)
                  .map((item) => (
                    <small key={item.id}>
                      Set {item.order_index + 1}: {item.notes}
                    </small>
                  ))}
              </>
            )}
            {movement.notes && <MovementNotes notes={movement.notes} />}
          </div>
        );
      })
    : null;

  return (
    <article
      ref={card}
      className={`history-card ${open ? 'open' : ''}${linked ? ' is-linked' : ''}`}
    >
      {!detailsOnly && (
        <button
          ref={summaryRef}
          className="history-card-summary"
          aria-expanded={open}
          onClick={() => {
            tapped.current = true;
            onToggle();
          }}
        >
          <i style={{ background: categoryColor }} aria-hidden="true" />
          <span className="history-card-copy">
            <strong>
              <span className="history-card-name">{workoutDisplayName(workout)}</span>
              {workout.is_sample && <em className="sample-tag">Sample</em>}
            </strong>
            <small>
              <WholeParts text={meta.join(' · ')} />
            </small>
            <TrainedWithPill
              trainedWith={workout.trained_with}
              trainedWithCount={workout.trained_with_count}
              viewerId={viewerId}
            />
          </span>
          <span className="history-card-metric num">
            {totalVolume > 0
              ? formatListVolume(totalVolume, weightUnit)
              : totalDistance > 0
                ? `${Number(totalDistance.toFixed(1))} km`
                : formatMinutesDuration(workout.duration_minutes)}
            {records > 0 && (
              <small>
                {records} {records === 1 ? 'PR' : 'PRs'}
              </small>
            )}
          </span>
          <span className="history-card-chevron" aria-hidden="true">
            <Icon name="chevron-down" />
          </span>
        </button>
      )}
      {discussion && !detailsOnly && <div className="history-card-social">{discussion}</div>}
      {open && (
        <div className={`history-detail${shared ? ' shared-session' : ''}`}>
          {detailsOnly && (
            <TrainedWithPill
              trainedWith={workout.trained_with}
              trainedWithCount={workout.trained_with_count}
              viewerId={viewerId}
            />
          )}
          {onPhotosChange && !detailsOnly ? (
            <WorkoutPhotoEditor
              workoutId={workout.id}
              photos={photos}
              subject={photoSubject}
              canAdd={false}
              onChange={(next) => {
                setPhotos(next);
                onPhotosChange();
              }}
            />
          ) : (
            photos.length > 0 && (
              <div className="history-workout-photos">
                <WorkoutPhotos photos={photos} subject={photoSubject} layout="strip" />
              </div>
            )
          )}
          {shared ? <div className="shared-session-exercises">{movements}</div> : movements}
          {skipped.length > 0 && (
            <p className="history-skipped">
              Skipped: {skipped.map((movement) => movement.exercise.name).join(', ')}
            </p>
          )}
          {!detailsOnly && workout.notes && (
            <p className="history-workout-notes">{workout.notes}</p>
          )}
          {onRepeat && onOpenCurrentWorkout && (
            <RepeatWorkoutButton
              name={workoutDisplayName(workout)}
              activeWorkout={activeWorkout}
              starting={repeatStarting}
              onRepeat={onRepeat}
              onOpenCurrent={onOpenCurrentWorkout}
            />
          )}
          {onResume && onEdit && onDelete && (
            <div className="workout-actions">
              <WorkoutShareMenu workout={workout} onShareCard={() => setShareOpen(true)} />
              {resumable && (
                <button
                  className="resume-workout-button pulse-button primary small"
                  type="button"
                  onClick={onResume}
                >
                  Resume
                </button>
              )}
              <button
                type="button"
                className="edit-workout-button pulse-button secondary small"
                onClick={onEdit}
              >
                Edit
              </button>
              <InlineConfirmButton
                className="delete-workout pulse-button danger-soft small"
                label="Delete"
                confirmLabel={
                  checkingLoss ? 'Checking awards…' : checkFailed ? 'Retry check' : 'Confirm delete'
                }
                disabled={checkingLoss}
                confirmationMessage={
                  checkFailed ? 'Could not check which awards you would lose.' : undefined
                }
                confirming={confirmingDelete && !borderLoss}
                buttonRef={deleteButtonRef}
                onRetry={checkFailed ? retryCheck : undefined}
                onConfirmingChange={setConfirmingDelete}
                onConfirm={onDelete}
              />
            </div>
          )}
          {borderLoss && onDelete && (
            <BorderLossDialog
              borders={borderLoss.borders}
              badges={borderLoss.badges}
              returnFocus={deleteButtonRef}
              onCancel={() => setConfirmingDelete(false)}
              onConfirm={() => {
                setConfirmingDelete(false);
                onDelete();
              }}
            />
          )}
          {shareOpen && (
            <WorkoutShareCard
              workout={workout}
              records={records}
              onClose={() => setShareOpen(false)}
            />
          )}
        </div>
      )}
    </article>
  );
}

export function HistorySetFlow({
  activity,
  bodyweight = null,
  sets,
  personalRecords,
  machinePhotos = [],
  loadKind,
}: {
  activity: string;
  bodyweight?: number | null;
  sets: TrackedSet[];
  personalRecords: PersonalRecord[];
  machinePhotos?: MachinePhoto[];
  loadKind?: LoadKind;
}) {
  const weightUnit = useWeightUnit();
  return (
    <div className="history-set-flow">
      {sets.map((item, index) => (
        <Fragment key={item.id}>
          <div className="history-set-pill" data-set-type={setKindOf(item)}>
            <b>Set {item.order_index + 1}</b>
            <span>{setResult(item, weightUnit, activity)}</span>
            {hasExtraReps(item) && <small>{extraRepsText(item)}</small>}
            {(item.bodyweight_kg ?? bodyweight) != null && (
              <small>
                {bodyweightContext(
                  item.weight_kg,
                  item.bodyweight_kg ?? bodyweight,
                  weightUnit,
                  loadKind,
                )}
              </small>
            )}
            {machinePhotos.length > 1 && (
              <small className="history-set-machine">
                {machinePhotos.find((photo) => photo.id === item.machine_photo_id)?.caption ??
                  'Machine not assigned'}
              </small>
            )}
            {item.rpe !== null && <small>RPE {item.rpe}</small>}
            <em>
              {item.set_type === 'warmup' || item.warmup
                ? 'Warm-up'
                : item.set_type === 'drop'
                  ? 'Drop'
                  : item.failed
                    ? 'Attempted'
                    : ''}
            </em>
            {personalRecords.some((record) => record.set_id === item.id) &&
              (() => {
                const setRecords = personalRecords.filter((record) => record.set_id === item.id);
                return (
                  <strong
                    className={`pr-badge${setRecords.some(isAllTimeRecord) ? ' is-all-time' : ''}`}
                    title={setRecords
                      .map((record) => `${recordScopeLabel(record)} ${recordTypeLabel(record)}`)
                      .join(', ')}
                  >
                    {recordBadgeLabel(setRecords)}
                  </strong>
                );
              })()}
          </div>
          {index < sets.length - 1 && (
            <div className="history-rest-gap">
              <i />
              <span>
                {item.rest_seconds !== null
                  ? `${formatSeconds(item.rest_seconds)} rest`
                  : 'Rest not set'}
              </span>
              <i />
            </div>
          )}
        </Fragment>
      ))}
    </div>
  );
}

export function MovementNotes({ notes }: { notes: string }) {
  return (
    <div className="movement-notes-display">
      {notes.split('\n').map((line, index) => {
        const video = line.match(/^Video - (.+?) @ ([0-9:]+): (https:\/\/\S+)$/);
        return video ? (
          <a key={`${line}-${index}`} href={video[3]} target="_blank" rel="noreferrer">
            <span aria-hidden="true">▶</span>
            <span>
              <b>{video[1]}</b>
              <small>Watch from {video[2]}</small>
            </span>
          </a>
        ) : (
          <p key={`${line}-${index}`}>{line}</p>
        );
      })}
    </div>
  );
}

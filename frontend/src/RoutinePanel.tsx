import {
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { api } from './api';
import { ExerciseCreditsContext } from './exerciseCreditsContext';
import { GuideCoach, type CoachStep } from './GuideCoach';
import { Icon } from './Icon';
import { Toast } from './Toast';
import { PopupDialog } from './PopupDialog';
import { RoutineMovementList } from './RoutineMovementList';
import { SplitVolumeChart } from './SplitVolumeChart';
import {
  canAddSplitDay,
  canAddSplitDayType,
  cardioBarWidth,
  hasSplitTemplate,
  legacySplitRoutine,
  moveSplitDay,
  routineFromTemplate,
  routineSaveError,
  scheduledSplit,
  splitChanged,
  splitEditorStart,
  splitOpensInUse,
  splitSavedMessage,
  splitSaveSchedule,
  type SplitSchedule,
  splitDayContribution as dayContribution,
  splitDayCount as dayCount,
  splitDayExtraChoices,
  splitDayExtraTypes,
  splitDayName,
  splitDaySummary as daySummary,
  splitDayTotal,
  splitDayTypes,
  splitFailure as failure,
  splitLostExercisesError,
  splitsActiveFirst,
  splitTemplateName,
  splitTypeNameError,
  nextSplitDayType,
  plannedMinutes,
  splitSetPips,
  withSplitDayExtraType,
  withSplitDayType,
} from './splitEditing';
import { dayStripes } from './dayColors';
import { exerciseMuscles, splitRowContributors, splitVolumeRows } from './splitTargets';
import { SplitMuscleSheet } from './SplitMuscleSheet';
import { motionReduced } from './motion';
import { useTrainingPreferences } from './trainingPreferencesContext';
import { useDiscardChangesGuard, type LeaveGuard } from './WorkoutEditGuard';
import { useWorkoutTypes } from './workoutTypesContext';
import { exitGuide, finishGuide, updateGuide, useActiveGuide } from './setupGuides';
import {
  splitConfirmCoach,
  splitEditorCoach,
  splitEditorFirstStage,
  splitEditorGuide,
  splitEditorIndex,
  splitEditorNextStage,
  splitEditorPreviousStage,
  splitGuideFlow,
  splitPageCoach,
  splitSavedOutcome,
  type CoachStepPlan,
  type CoachTarget,
  type SplitEditorGuide,
  type SplitEditorStage,
  type SplitGuideFlow,
} from './setupGuideCoach';
import { formatWeight } from './weightUnits';
import { NEW_WORKOUT_TYPE_COLOR } from './workoutTypes';
import { localDate } from './utils';
import { SPLIT_TEMPLATES } from './trainingSplit';
import type {
  Exercise,
  Routine,
  RoutineDay,
  RoutineMovement,
  TrainingSplit,
  WorkoutType,
} from './types';
import './routines.css';

/** A day's colour: its workout type's, or stripes of each type on a mixed day. */
function dayColour(day: RoutineDay, types: WorkoutType[], direction?: string): string | null {
  const colours = splitDayTypes(day, types).map((type) => type.color);
  return colours.length ? dayStripes(colours, direction) : null;
}

function RoutinePattern({ days }: { days: RoutineDay[] }) {
  const { types } = useWorkoutTypes();
  return (
    <span className="routine-pattern" aria-hidden="true">
      {days.map((day, index) => {
        const colour = dayColour(day, types, 'to right');
        return (
          <i
            key={index}
            className={colour ? undefined : 'is-rest'}
            style={colour ? { background: colour } : undefined}
          />
        );
      })}
    </span>
  );
}

/** A day's cycle as one row per exercise, with a block for each planned set. */
function RoutineCycle({ routine }: { routine: Routine }) {
  const [showMuscles, setShowMuscles] = useState(false);
  return (
    <div className="routine-cycle-view">
      <div className="routine-cycle-tools">
        <button
          type="button"
          className="routine-muscle-toggle"
          aria-pressed={showMuscles}
          onClick={() => setShowMuscles((value) => !value)}
        >
          Muscles
        </button>
      </div>
      <ol className="routine-cycle">
        {routine.days.map((day, index) => {
          const total = splitDayTotal(day);
          return (
            <li
              key={index}
              className={day.workout_type ? undefined : 'is-rest'}
              style={
                { '--day-colour': day.workout_type?.color ?? 'var(--p-deemph)' } as CSSProperties
              }
            >
              <div className="routine-cycle-day">
                <span className="routine-cycle-number">{index + 1}</span>
                <strong>{splitDayName(day)}</strong>
                {total && <span className="routine-cycle-total">{total}</span>}
              </div>
              {day.movements.length ? (
                <ul>
                  {day.movements.map((movement, mi) => {
                    const cardio = movement.exercise.kind === 'cardio';
                    const length = plannedMinutes(movement);
                    const count = movement.sets.length;
                    const pips = splitSetPips(count);
                    return (
                      <li className="routine-exercise" key={mi}>
                        <span className="routine-exercise-label">
                          {movement.exercise.name}
                          {showMuscles && <small>{exerciseMuscles(movement.exercise)}</small>}
                        </span>
                        {cardio ? (
                          <span className="routine-cardio-length">
                            <span
                              className="routine-cardio-bar"
                              aria-hidden="true"
                              style={{ width: `${cardioBarWidth(length)}px` }}
                            />
                            {length} min
                          </span>
                        ) : (
                          <span
                            className="routine-pips"
                            role="img"
                            aria-label={`${count} ${count === 1 ? 'set' : 'sets'}`}
                          >
                            {Array.from({ length: pips.shown }, (_, pip) => (
                              <i key={pip} />
                            ))}
                            {pips.more > 0 && <span>+{pips.more}</span>}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="routine-cycle-empty">
                  {day.workout_type_id ? 'No exercises' : 'Rest day'}
                </p>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Keeps `open`, a screen nobody tapped for just now, until the editor has closed. */
export type SaveHold = (open: () => void) => void;

/** What was typed in a split whose save failed, and the split it changes. */
export interface SplitDraft {
  from: Routine;
  value: Routine;
  schedule?: SplitSchedule;
}

export function RoutinePanel({
  ownerId,
  own,
  active = true,
  revision,
  heading = 'Splits',
  embedded = false,
  activeId,
  initialOpenId,
  editActive = false,
  onEditedActive,
  leaveGuard,
  saveHold,
  draft,
  onSaveLost,
  onOpenSplits,
  onUsed,
  onChanged,
  trainingSplit,
  renderPreview,
}: {
  trainingSplit?: TrainingSplit | null;
  renderPreview?: (split: TrainingSplit) => ReactNode;
  ownerId: string;
  own: boolean;
  active?: boolean;
  revision?: string | null;
  heading?: string;
  /** Sits inside a page that already names it, so the card chrome and title are hidden. */
  embedded?: boolean;
  activeId?: string | null;
  initialOpenId?: string;
  /** Opens on the active split's editor, which goes back through `onEditedActive` when it closes. */
  editActive?: boolean;
  /**
   * Called with a message to show after a save, or null when nothing was saved. `next` opens the
   * screen that waited for the editor, in place of the one it was opened from.
   */
  onEditedActive?: (message: string | null, next?: () => void) => void;
  /** Set while the editor is open, for a page that closes it by opening another screen. */
  leaveGuard?: RefObject<LeaveGuard | null>;
  /** Set while a split is being saved: keeps a screen that opens by itself until that is done. */
  saveHold?: RefObject<SaveHold | null>;
  /** Opens on the editor with what a failed save left behind. */
  draft?: SplitDraft;
  /** The save failed after the person had left the page, so the editor could not say so. */
  onSaveLost?: (draft: SplitDraft, reason: unknown) => void;
  onOpenSplits?: (routineId?: string) => void;
  onUsed?: (split: TrainingSplit) => void;
  onChanged?: (routineId: string) => void;
}) {
  const headingId = useId();
  const [routines, setRoutines] = useState<Routine[] | null>(null);
  const [editing, setEditing] = useState<Routine | null>(draft?.from ?? null);
  const [using, setUsing] = useState<Routine | null>(null);
  const [deleting, setDeleting] = useState<Routine | null>(null);
  const [startDate, setStartDate] = useState(localDate());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string[]>([]);
  const [importedId, setImportedId] = useState<string | null>(null);
  const locked = useRef(false);
  const [expandedId, setExpandedId] = useState<string | null>(initialOpenId ?? activeId ?? null);
  const guideRunning = useActiveGuide('split');
  // The splits guide runs on your own splits page only.
  const guide = embedded && own ? guideRunning : null;
  // With an active split the guide adds rep ranges to it; otherwise it builds and starts one.
  const guideFlow = splitGuideFlow(activeId);
  const previousActive = useRef(activeId);
  const panelRef = useRef<HTMLElement>(null);
  const focusCard = useRef<string | null>(null);
  useEffect(() => {
    if (activeId !== previousActive.current) {
      previousActive.current = activeId;
      if (activeId) setExpandedId(activeId);
    }
  }, [activeId]);
  useEffect(() => {
    if (!embedded || !focusCard.current) return;
    const card = [...(panelRef.current?.querySelectorAll<HTMLElement>('.routine-card') ?? [])].find(
      (el) => el.dataset.routineId === focusCard.current,
    );
    if (!card) return;
    card.querySelector<HTMLElement>('summary')?.focus({ preventScroll: true });
    card.scrollIntoView?.({ block: 'nearest' });
    focusCard.current = null;
  }, [embedded, expandedId, routines, activeId]);
  const types = useWorkoutTypes();
  useEffect(() => {
    if (!active) return;
    let live = true;
    (own ? api.routines.list() : api.routines.profile(ownerId)).then(
      (items) => {
        if (live) {
          setRoutines(items);
          setError(null);
        }
      },
      (reason) => {
        if (live) setError(failure(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [ownerId, own, active, revision, attempt]);

  async function run(action: () => Promise<void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
      window.dispatchEvent(new Event('focus'));
    } catch (reason) {
      setError(failure(reason));
      if (left.current && sent.current) onSaveLost?.(sent.current, reason);
    } finally {
      locked.current = false;
      sent.current = null;
      if (saveHold && !left.current) saveHold.current = null;
      setBusy(false);
    }
  }
  /** The split being saved, as it was typed. */
  const sent = useRef<SplitDraft | null>(null);
  /** A screen that opened by itself during a save, which may fail. It waits for the editor. */
  const afterEditor = useRef<(() => void) | null>(null);
  function beginSave(typed: SplitDraft) {
    sent.current = typed;
    if (!saveHold) return;
    saveHold.current = (open) => {
      afterEditor.current = open;
    };
  }
  /** The person went to another screen, perhaps while a save was under way. */
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
      afterEditor.current = null;
      if (saveHold) saveHold.current = null;
    };
  }, [saveHold]);
  /** The editor has closed, after a save (with its message) or without one. */
  function editorClosed(message: string | null) {
    const next = afterEditor.current;
    afterEditor.current = null;
    if (next) {
      // The editor is still in the page until the next render, but has nothing left to ask.
      if (leaveGuard) leaveGuard.current = null;
      onEditedActive?.(message, next);
    } else if (direct === 'open') {
      // After they left, only the message shows: the screen now open stays.
      if (left.current) onEditedActive?.(message, () => undefined);
      else onEditedActive?.(message);
    }
  }
  async function copy(routine: Routine) {
    await run(async () => {
      const saved = await api.routines.copy(ownerId, routine.id);
      setImportedId(saved.id);
      setCopied((ids) => [...ids, routine.id]);
      await types.reload();
      setEditing(saved);
    });
  }
  const legacy = embedded ? legacySplitRoutine(trainingSplit, types.types) : null;
  const items = [...(legacy ? [legacy] : []), ...(routines ?? [])];
  // An Edit split button goes straight to the editor; the library waits behind All splits.
  const [direct, setDirect] = useState<'waiting' | 'open' | null>(
    editActive && draft ? 'open' : editActive && activeId ? 'waiting' : null,
  );
  if (direct === 'waiting' && routines && !types.loading) {
    const active = items.find((routine) => routine.id === activeId);
    setDirect(active ? 'open' : null);
    if (active) setEditing(structuredClone(active));
  }
  const displayed = splitsActiveFirst(items, activeId);
  const hasTemplate = (preset: (typeof SPLIT_TEMPLATES)[number]) =>
    hasSplitTemplate(routines, preset);
  function template(id: string) {
    const existing = SPLIT_TEMPLATES.find((t) => t.id === id);
    if (existing && hasTemplate(existing)) return;
    setError(null);
    setEditing(routineFromTemplate(id, types.types));
  }
  const showView = !own && copied.length > 0 && onOpenSplits;
  return (
    <section
      className={embedded ? 'routine-panel routine-panel-embedded' : 'pulse-card routine-panel'}
      aria-labelledby={headingId}
      ref={panelRef}
    >
      {embedded ? (
        <header className="routine-heading split-library-heading">
          <h2 id={headingId}>{heading}</h2>
          <button
            type="button"
            className="pulse-button link small routine-link"
            disabled={busy || types.loading}
            onClick={() => template('custom')}
          >
            <Icon name="plus" />
            New split
          </button>
        </header>
      ) : (
        <header className="routine-heading">
          <h2 id={headingId}>{heading}</h2>
          {own && onOpenSplits && (
            <button
              type="button"
              className="pulse-button link small routine-link"
              onClick={() => onOpenSplits()}
            >
              My splits
              <Icon name="chevron-right" />
            </button>
          )}
        </header>
      )}
      {own && !embedded && (
        <div className="routine-create">
          <button
            type="button"
            className="pulse-button tonal block"
            disabled={busy || types.loading}
            onClick={() => template('custom')}
          >
            <Icon name="plus" />
            New split
          </button>
        </div>
      )}
      {error && !editing && !using && !deleting && (
        <p className="inline-error" role="alert">
          {error}{' '}
          <button
            type="button"
            className="pulse-button link small"
            onClick={() => setAttempt((x) => x + 1)}
          >
            Try again
          </button>
        </p>
      )}
      {notice && <Toast id={notice} message={notice} onDismiss={() => setNotice(null)} />}
      {showView && (
        <div className="routine-notice">
          <button
            type="button"
            className="pulse-button link small routine-link"
            onClick={() => onOpenSplits(importedId ?? undefined)}
          >
            View my splits
            <Icon name="chevron-right" />
          </button>
        </div>
      )}
      {!routines && !error && <p role="status">Loading splits…</p>}
      {routines && displayed.length === 0 && <p className="shared-card-empty">No saved splits.</p>}
      <div className="routine-list">
        {displayed.map((routine) => (
          <details
            className="routine-card"
            key={routine.id}
            data-routine-id={routine.id}
            open={embedded ? expandedId === routine.id : routine.id === initialOpenId || undefined}
          >
            <summary
              onClick={
                embedded
                  ? (event) => {
                      event.preventDefault();
                      setExpandedId((current) => (current === routine.id ? null : routine.id));
                    }
                  : undefined
              }
            >
              <span className="routine-card-title">
                <strong>{routine.name}</strong>
                <span className="routine-card-meta">
                  <span>{dayCount(routine.days)}</span>
                </span>
              </span>
              {own && routine.id === activeId && <span className="routine-active">Active</span>}
              <Icon name="chevron-down" />
              <RoutinePattern days={routine.days} />
            </summary>
            {embedded && routine.id === activeId && trainingSplit && renderPreview && (
              <div className="split-card-preview">{renderPreview(trainingSplit)}</div>
            )}
            {embedded && routine.id === activeId ? (
              routine.days.some((day) => day.movements.length > 0) && (
                <details className="split-plan-exercises">
                  <summary>Exercises &amp; sets</summary> <RoutineCycle routine={routine} />
                </details>
              )
            ) : (
              <RoutineCycle routine={routine} />
            )}
            <div className="routine-actions">
              {own ? (
                <>
                  <button
                    type="button"
                    className="pulse-button secondary small"
                    onClick={() => {
                      setError(null);
                      setEditing(structuredClone(routine));
                    }}
                  >
                    Edit split
                  </button>
                  {routine.id !== 'current-split' && routine.id !== activeId && (
                    <button
                      type="button"
                      className="pulse-button secondary small icon-only routine-remove"
                      disabled={busy}
                      aria-label={`Delete ${routine.name}`}
                      onClick={() => {
                        setError(null);
                        setDeleting(routine);
                      }}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                  <button
                    type="button"
                    className={
                      routine.id === activeId
                        ? 'pulse-button secondary small'
                        : 'pulse-button primary small routine-primary'
                    }
                    onClick={() => {
                      setError(null);
                      setStartDate(
                        routine.id === activeId
                          ? (trainingSplit?.start_date ?? localDate())
                          : localDate(),
                      );
                      setUsing(routine);
                    }}
                  >
                    {routine.id === activeId ? 'Change schedule' : 'Use split'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="pulse-button primary small routine-primary routine-save"
                  disabled={busy || copied.includes(routine.id)}
                  onClick={() => void copy(routine)}
                >
                  {copied.includes(routine.id) ? (
                    <>
                      <Icon name="check" />
                      Saved
                    </>
                  ) : (
                    'Save split'
                  )}
                </button>
              )}
            </div>
          </details>
        ))}
      </div>
      {embedded && (
        <section className="split-library-templates" aria-label="Split templates">
          <h2>Templates</h2>
          <div className="split-templates">
            {SPLIT_TEMPLATES.map((preset) => (
              <button
                type="button"
                key={preset.id}
                className="split-template"
                disabled={
                  busy || !routines || types.loading || !!types.error || hasTemplate(preset)
                }
                title={hasTemplate(preset) ? 'Already in My splits' : undefined}
                onClick={() => template(preset.id)}
              >
                <span>
                  <strong>{splitTemplateName(preset)}</strong>
                  <Icon name={hasTemplate(preset) ? 'check' : 'plus'} />
                </span>
                <span className="split-template-pattern" aria-hidden="true">
                  {preset.types.map((id, index) => (
                    <i
                      key={index}
                      className={id === null ? 'is-rest' : ''}
                      style={
                        id
                          ? { backgroundColor: types.types.find((t) => t.id === id)?.color }
                          : undefined
                      }
                    />
                  ))}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {guide && !editing && !using && !deleting && !notice && (
        <GuideCoach
          floating
          {...pageGuideStep(guide, guideFlow, activeId, routines)}
          onExit={() => exitGuide('split')}
        />
      )}
      {editing && (
        <RoutineEditor
          key={editing.id || 'new'}
          routine={editing}
          schedule={
            editing.id === 'current-split' || editing.id === trainingSplit?.routine_id
              ? (trainingSplit ?? undefined)
              : undefined
          }
          busy={busy}
          error={error}
          guide={guide ? splitEditorGuide(guideFlow, editing) : undefined}
          activeId={activeId}
          activeName={items.find((item) => item.id === activeId)?.name}
          // A profile's splits don't know which one is in use, so only the splits page offers it.
          canUse={own && embedded}
          leaveGuard={leaveGuard}
          draft={editing === draft?.from ? draft : undefined}
          onShowAll={
            direct === 'open'
              ? () => {
                  if (busy) return;
                  afterEditor.current = null;
                  setDirect(null);
                  setEditing(null);
                  setError(null);
                }
              : undefined
          }
          onClose={() => {
            if (busy) return;
            setEditing(null);
            setError(null);
            editorClosed(null);
          }}
          onSave={(next, schedule) =>
            void run(async () => {
              beginSave({ from: editing, value: next, schedule });
              const legacyEdit = next.id === 'current-split';
              const content = { name: next.name, shared: next.shared, days: next.days };
              const saved =
                next.id && !legacyEdit
                  ? await (schedule ? api.routines.save(next, schedule) : api.routines.save(next))
                  : await (schedule
                      ? api.routines.create(content, schedule)
                      : api.routines.create(content));
              if (own)
                setRoutines((items) => [
                  saved,
                  ...(items ?? []).filter((item) => item.id !== saved.id),
                ]);
              if (schedule) onUsed?.(scheduledSplit(saved, schedule));
              focusCard.current = saved.id;
              setEditing(null);
              setExpandedId(saved.id);
              const started = !!schedule?.enabled && next.id !== activeId;
              const message = splitSavedMessage(saved.name, started);
              if (direct !== 'open') setNotice(message);
              if (guide) {
                // A split saved without using it still needs starting.
                const outcome = splitSavedOutcome(
                  saved.id,
                  activeId,
                  legacyEdit,
                  !!schedule?.enabled,
                );
                if (outcome.finish) finishGuide('split');
                else updateGuide('split', { useRoutineId: outcome.useRoutineId });
              }
              onChanged?.(saved.id);
              editorClosed(message);
            })
          }
        />
      )}
      {using && (
        <PopupDialog
          title="Use split"
          className="routine-use-dialog"
          busy={busy}
          onClose={() => setUsing(null)}
          actions={
            <>
              <button type="button" disabled={busy} onClick={() => setUsing(null)}>
                Cancel
              </button>
              <button
                type="submit"
                form="routine-use-form"
                className="popup-primary-action"
                disabled={busy}
              >
                {busy ? 'Saving…' : 'Use this split'}
              </button>
            </>
          }
        >
          <form
            id="routine-use-form"
            className="routine-use"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const saved =
                  using.id === 'current-split'
                    ? await api.saveTrainingSplit({
                        ...trainingSplit!,
                        start_date: startDate,
                        enabled: true,
                        // Splits follow logged workouts; saving here moves a By date split over.
                        progression: 'workouts',
                      })
                    : await api.routines.use(using.id, startDate);
                focusCard.current = using.id;
                onUsed?.(saved);
                setUsing(null);
                if (guide?.useRoutineId === using.id) finishGuide('split');
              });
            }}
          >
            <div className="routine-use-summary">
              <strong>{using.name}</strong>
              <span>{dayCount(using.days)}</span>
              <RoutinePattern days={using.days} />
            </div>
            <label>
              Start date
              <input
                type="date"
                required
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                disabled={busy}
              />
            </label>
            {error && (
              <p role="alert" className="inline-error">
                {error}
              </p>
            )}
          </form>
          {guide?.useRoutineId === using.id && (
            <GuideCoach
              {...confirmCoach()}
              onBack={() => {
                if (!busy) setUsing(null);
              }}
              onExit={() => exitGuide('split')}
            />
          )}
        </PopupDialog>
      )}
      {deleting && (
        <PopupDialog
          title="Delete split?"
          size="compact"
          busy={busy}
          onClose={() => setDeleting(null)}
          actions={
            <>
              <button type="button" autoFocus disabled={busy} onClick={() => setDeleting(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="popup-primary-action is-danger"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await api.routines.remove(deleting.id);
                    onChanged?.(deleting.id);
                    setRoutines((items) => items!.filter((item) => item.id !== deleting.id));
                    setDeleting(null);
                  })
                }
              >
                {busy ? 'Deleting…' : 'Delete split'}
              </button>
            </>
          }
        >
          <div className="routine-confirm">
            <p>
              {deleting.name} will be removed from your library and profile. Friends keep their
              saved copies.
            </p>
            {error && (
              <p role="alert" className="inline-error">
                {error}
              </p>
            )}
          </div>
        </PopupDialog>
      )}
    </section>
  );
}

/** The splits page's controls each step of the splits guide is about. */
function splitCoachSelector(target: CoachTarget, routineId?: string): string | undefined {
  switch (target) {
    case 'split.templates':
      return '.split-library-templates';
    case 'split.edit':
      return `.routine-card[data-routine-id="${routineId}"] .routine-actions > button:first-child`;
    case 'split.use':
      return `.routine-card[data-routine-id="${routineId}"] .routine-primary`;
    case 'split.days':
      return '.routine-day-list';
    case 'split.reps':
      return '.routine-day.is-open .routine-rep-range';
    case 'split.save':
      return '.routine-editor-save';
    case 'split.confirm':
      return '.routine-use-dialog .popup-primary-action';
    default:
      return undefined;
  }
}

/** A shared coach step as the web's coach shows it, with Next moving on by `onNext`. */
function coachStep(
  { target, routineId, next, ...copy }: CoachStepPlan,
  onNext?: () => void,
): CoachStep {
  return {
    ...copy,
    target: splitCoachSelector(target, routineId),
    next: next && onNext && { disabled: next.disabled, onClick: onNext },
  };
}

/** The guide's step on the splits page itself, outside the editor. */
function pageGuideStep(
  guide: { useRoutineId?: string; facts: { rotation: string[] } },
  flow: SplitGuideFlow,
  activeId: string | null | undefined,
  routines: Routine[] | null,
): { step: CoachStep; index: number; total: number } {
  const place = splitPageCoach(guide, flow, activeId, routines);
  return { ...place, step: coachStep(place.step) };
}

/** The last step, in Use split's confirmation. */
function confirmCoach(): { step: CoachStep; index: number; total: number } {
  const place = splitConfirmCoach();
  return { ...place, step: coachStep(place.step) };
}

function RoutineEditor({
  routine,
  schedule,
  busy,
  error,
  guide,
  activeId,
  activeName,
  canUse,
  leaveGuard,
  draft,
  onShowAll,
  onSave,
  onClose,
}: {
  routine: Routine;
  schedule?: TrainingSplit;
  busy: boolean;
  error: string | null;
  /** The splits guide's steps inside the editor, while it runs. */
  guide?: SplitEditorGuide;
  /** The split in use, which using this one replaces. */
  activeId?: string | null;
  activeName?: string;
  /** Whether the editor offers Use this split. */
  canUse: boolean;
  leaveGuard?: RefObject<LeaveGuard | null>;
  draft?: SplitDraft;
  /** Opens the library from an editor that was opened without it. */
  onShowAll?: () => void;
  onSave: (value: Routine, schedule?: SplitSchedule) => void;
  onClose: () => void;
}) {
  const formId = useId();
  const [opened] = useState(() => ({
    startDate: splitEditorStart(schedule, localDate()),
    inUse: canUse && splitOpensInUse(routine, schedule, activeId, !!guide),
  }));
  const [startDate, setStartDate] = useState(draft?.schedule?.start_date ?? opened.startDate);
  const [inUse, setInUse] = useState(draft ? !!draft.schedule?.enabled : opened.inUse);
  const replaces = inUse && activeId && activeId !== routine.id ? activeName : undefined;
  const [typeName, setTypeName] = useState('');
  const [addingType, setAddingType] = useState(false);
  const [value, setValue] = useState(() => structuredClone(draft?.value ?? routine));
  const changed =
    splitChanged(routine, value) ||
    inUse !== opened.inUse ||
    (inUse && startDate !== opened.startDate);
  const ownGuard = useRef<LeaveGuard | null>(null);
  const guard = leaveGuard ?? ownGuard;
  const discardQuestion = useDiscardChangesGuard({
    guard,
    // A save under way keeps the changes, so nothing is asked while it runs.
    unsaved: (changed || typeName.trim() !== '') && !busy,
    message: 'Your changes to this split will be lost.',
    onDiscard: onClose,
  });
  /** Every way out goes through here: it asks first while there are unsaved changes. */
  function leave(go: () => void) {
    if (!guard.current?.(go)) go();
  }
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [validation, setValidation] = useState<string | null>(null);
  const [sentDays, setSentDays] = useState(value.days);
  const [attempt, setAttempt] = useState(0);
  const [openDay, setOpenDay] = useState<number | null>(() => {
    const first = routine.days.findIndex((item) => item.workout_type_id);
    return first < 0 ? 0 : first;
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [reveal, setReveal] = useState(0);
  const dayListRef = useRef<HTMLOListElement>(null);
  const [cardioGoal, setCardioGoal] = useState<number | null>(null);
  const [guideStep, setGuideStep] = useState<SplitEditorStage>(() => splitEditorFirstStage(guide));
  const guideFacts = useActiveGuide('split')?.facts;
  const alertRef = useRef<HTMLParagraphElement>(null);
  const types = useWorkoutTypes();
  const musclePreferences = useTrainingPreferences().preferences;
  const muscleGoal = musclePreferences?.weekly_muscle_set_goal ?? 10;
  const muscleGoals = musclePreferences?.weekly_muscle_set_goals;
  // The library's copies reflect partial-set changes made from the credits popup.
  const libraryExercises = useContext(ExerciseCreditsContext)?.exercises;
  const latest = (exercise: Exercise) =>
    libraryExercises?.find((item) => item.id === exercise.id) ?? exercise;
  const creditDays = value.days.map((item) => ({
    ...item,
    movements: item.movements.map((m) => ({ ...m, exercise: latest(m.exercise) })),
  }));
  const volume = splitVolumeRows(creditDays, muscleGoal, muscleGoals, cardioGoal);
  const focusRow =
    [...volume.rows, ...(volume.cardio ? [volume.cardio] : [])].find(
      (item) => item.key === selected,
    ) ?? null;
  // A row that is no longer planned has nothing left to show.
  const focus = focusRow?.key ?? null;
  // A refusal is about the days as they were sent. After a change, only what still holds is shown.
  const refusal =
    error && value.days !== sentDays ? splitLostExercisesError(value.days, exercises) : error;
  const message = validation || refusal;
  useEffect(() => {
    if (!reveal) return;
    // After the day has slid open, bring its first highlighted exercise into view.
    const reduced = motionReduced();
    const timer = window.setTimeout(
      () =>
        dayListRef.current
          ?.querySelector('.routine-day.is-open .routine-exercise-row.is-contributor')
          ?.scrollIntoView?.({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }),
      reduced ? 0 : 300,
    );
    return () => window.clearTimeout(timer);
  }, [reveal]);
  useEffect(() => {
    let live = true;
    // Without cardio goals the chart still shows planned minutes.
    api.getCardioPreferences().then(
      (preferences) => {
        if (live)
          setCardioGoal(preferences.goals.reduce((total, goal) => total + goal.minutes, 0) || null);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    let live = true;
    api.listExercises().then(
      (items) => {
        if (live) {
          setExercises(items);
          setLoadError(null);
        }
      },
      (reason) => {
        if (live) setLoadError(failure(reason));
      },
    );
    return () => {
      live = false;
    };
  }, [attempt]);
  useEffect(() => {
    // Not 'nearest': that stops at the edge, underneath the screen's header.
    // And not when the refusal is worked out again, away from the exercise being corrected.
    if (validation || error) alertRef.current?.scrollIntoView?.({ block: 'center' });
  }, [validation, error]);
  useEffect(() => {
    // A save can be refused for an exercise that another device removed: stop offering it.
    if (error) api.listExercises().then(setExercises, () => undefined);
  }, [error]);
  function day(index: number, next: RoutineDay) {
    setValue((current) => ({
      ...current,
      days: current.days.map((item, i) => (i === index ? next : item)),
    }));
  }
  function move(index: number, direction: -1 | 1) {
    setValue((current) => ({ ...current, days: moveSplitDay(current.days, index, direction) }));
    setOpenDay(index + direction);
  }
  function plan(
    dayIndex: number,
    movementIndex: number,
    change: (movement: RoutineMovement) => RoutineMovement | null,
  ) {
    setValue((current) => ({
      ...current,
      days: current.days.map((item, i) =>
        i === dayIndex
          ? {
              ...item,
              movements: item.movements.map((m, mi) =>
                mi === movementIndex ? (change(m) ?? m) : m,
              ),
            }
          : item,
      ),
    }));
  }
  function showInSplit() {
    const first = focus ? splitRowContributors(creditDays, focus)[0] : undefined;
    setSheetOpen(false);
    if (!first) return;
    setOpenDay(first.day);
    setReveal((count) => count + 1);
  }
  function addDay(next: RoutineDay) {
    setValue((current) => ({ ...current, days: [...current.days, next] }));
    setOpenDay(value.days.length);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || addingType || types.loading || types.error) return;
    const invalid = routineSaveError(value, types.types);
    setValidation(invalid);
    if (invalid) return;
    setSentDays(value.days);
    onSave(value, splitSaveSchedule(inUse, startDate, schedule));
  }
  const canSave = !busy && !addingType && !types.loading && !types.error && !loadError;
  return (
    <PopupDialog
      variant="screen"
      title={routine.id ? 'Edit split' : 'New split'}
      className="routine-editor-dialog routine-editor-screen"
      headerActions={
        <button
          type="submit"
          form={formId}
          className="overlay-header-save routine-editor-save"
          disabled={!canSave}
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
      }
      onClose={() => leave(onClose)}
    >
      <form id={formId} onSubmit={submit} className="routine-editor">
        <fieldset disabled={busy}>
          <div className="routine-title-row">
            <input
              className="routine-name-input"
              aria-label="Split name"
              required
              maxLength={40}
              value={value.name}
              onChange={(event) => setValue({ ...value, name: event.target.value })}
            />
            {onShowAll && (
              <button
                type="button"
                className="pulse-button link small routine-link split-editor-all"
                onClick={() => leave(onShowAll)}
              >
                All splits
                <Icon name="chevron-right" />
              </button>
            )}
          </div>
          {canUse && (
            <div className="split-editor-schedule">
              <label className="routine-active-toggle">
                <input
                  type="checkbox"
                  role="switch"
                  checked={inUse}
                  onChange={(event) => setInUse(event.target.checked)}
                />
                <span>Use this split</span>
              </label>
              {inUse && (
                <label className="split-editor-start">
                  from
                  <input
                    type="date"
                    aria-label="Starts"
                    required
                    value={startDate}
                    onChange={(event) => setStartDate(event.target.value)}
                  />
                </label>
              )}
              {replaces && <p className="split-editor-replaces">Replaces {replaces}.</p>}
            </div>
          )}
          {types.error && (
            <p className="inline-error" role="alert">
              {types.error}{' '}
              <button
                type="button"
                className="pulse-button link small"
                onClick={() => void types.reload()}
              >
                Retry workout types
              </button>
            </p>
          )}
          {loadError && (
            <p role="alert" className="inline-error">
              {loadError}{' '}
              <button
                type="button"
                className="pulse-button link small"
                onClick={() => setAttempt((x) => x + 1)}
              >
                Try again
              </button>
            </p>
          )}
          {message && (
            <p role="alert" className="inline-error" ref={alertRef}>
              {message}
            </p>
          )}
          <SplitVolumeChart
            days={creditDays}
            muscleGoal={muscleGoal}
            muscleGoals={muscleGoals}
            cardioGoal={cardioGoal}
            selected={focus}
            onSelect={(key) => {
              setSelected(key);
              setSheetOpen(true);
            }}
          />
          <h3 className="routine-cycle-heading">Cycle · {dayCount(value.days)}</h3>
          <ol className="routine-day-list" ref={dayListRef}>
            {value.days.map((item, di) => {
              const open = openDay === di;
              const contribution = dayContribution(creditDays[di], focus);
              const bodyId = `${formId}-day-${di}`;
              return (
                <li
                  key={di}
                  className={[
                    'routine-day',
                    open ? 'is-open' : '',
                    focus && !contribution ? 'is-dim' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={
                    {
                      '--day-colour': dayColour(item, types.types) ?? 'var(--p-deemph)',
                    } as CSSProperties
                  }
                >
                  <button
                    type="button"
                    className="routine-day-toggle"
                    aria-expanded={open}
                    aria-controls={bodyId}
                    onClick={() => setOpenDay(open ? null : di)}
                  >
                    <span className="routine-day-bar" aria-hidden="true" />
                    <span className="routine-day-title">
                      <strong>
                        Day {di + 1} · {splitDayName(item, types.types)}
                      </strong>
                      <small>{daySummary(item)}</small>
                    </span>
                    {contribution && <span className="routine-day-hit">{contribution}</span>}
                    <Icon name="chevron-down" />
                  </button>
                  {/* Kept mounted so it can slide shut; inert keeps a closed day out of reach. */}
                  <div className="routine-day-panel" inert={!open}>
                    <div className="routine-day-clip">
                      <section
                        className="routine-day-body"
                        id={bodyId}
                        aria-label={`Day ${di + 1}`}
                      >
                        <div className="routine-day-tools">
                          <span className="routine-day-types">
                            <select
                              className="routine-day-type"
                              aria-label={`Day ${di + 1} workout type`}
                              value={item.workout_type_id ?? ''}
                              onChange={(event) => {
                                const type =
                                  types.types.find((t) => t.id === event.target.value) ?? null;
                                day(di, withSplitDayType(item, type));
                              }}
                            >
                              <option value="">Rest</option>
                              {types.types
                                .filter((t) => !t.archived || t.id === item.workout_type_id)
                                .map((t) => (
                                  <option value={t.id} key={t.id}>
                                    {t.name}
                                    {t.archived ? ' (removed)' : ''}
                                  </option>
                                ))}
                            </select>
                            {splitDayExtraTypes(item, types.types).map((extra, ei) => {
                              const name = extra?.name ?? 'Removed type';
                              return (
                                <span
                                  className="routine-day-extra"
                                  key={item.extra_workout_type_ids?.[ei] ?? ei}
                                >
                                  <select
                                    className="routine-day-type"
                                    aria-label={`Day ${di + 1} workout type ${ei + 2}`}
                                    value={item.extra_workout_type_ids?.[ei] ?? ''}
                                    onChange={(event) => {
                                      const type = types.types.find(
                                        (t) => t.id === event.target.value,
                                      );
                                      if (type) day(di, withSplitDayExtraType(item, ei, type));
                                    }}
                                  >
                                    {!extra && <option value="">Removed type</option>}
                                    {splitDayExtraChoices(item, ei, types.types).map((t) => (
                                      <option value={t.id} key={t.id}>
                                        {t.name}
                                        {t.archived ? ' (removed)' : ''}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    className="routine-icon-button routine-day-extra-remove"
                                    aria-label={`Remove ${name} from day ${di + 1}`}
                                    title={`Remove ${name}`}
                                    onClick={() => day(di, withSplitDayExtraType(item, ei, null))}
                                  >
                                    <Icon name="close" />
                                  </button>
                                </span>
                              );
                            })}
                            {canAddSplitDayType(item, types.types) && (
                              <button
                                type="button"
                                className="routine-icon-button routine-day-add-type"
                                aria-label={`Add a workout type to day ${di + 1}`}
                                title="Add a workout type"
                                onClick={() =>
                                  day(
                                    di,
                                    withSplitDayExtraType(
                                      item,
                                      item.extra_workout_type_ids?.length ?? 0,
                                      nextSplitDayType(item, types.types),
                                    ),
                                  )
                                }
                              >
                                <Icon name="plus" />
                              </button>
                            )}
                          </span>
                          <span className="routine-day-spacer" />
                          <button
                            type="button"
                            className="routine-icon-button"
                            aria-label={`Move day ${di + 1} earlier`}
                            disabled={di === 0}
                            onClick={() => move(di, -1)}
                          >
                            <Icon name="up" />
                          </button>
                          <button
                            type="button"
                            className="routine-icon-button"
                            aria-label={`Move day ${di + 1} later`}
                            disabled={di === value.days.length - 1}
                            onClick={() => move(di, 1)}
                          >
                            <Icon name="down" />
                          </button>
                          <button
                            type="button"
                            className="routine-icon-button"
                            aria-label={`Remove day ${di + 1}`}
                            disabled={value.days.length === 1}
                            onClick={() => {
                              setValue({ ...value, days: value.days.filter((_, i) => i !== di) });
                              setOpenDay(null);
                            }}
                          >
                            <Icon name="close" />
                          </button>
                        </div>
                        <RoutineMovementList
                          movements={item.movements}
                          exercises={exercises}
                          target={`day ${di + 1}`}
                          fieldLabel={(mi) => `Day ${di + 1} exercise ${mi + 1}`}
                          latest={latest}
                          canAdd={!!item.workout_type_id}
                          highlight={contribution ? focus : null}
                          onChange={(movements) => day(di, { ...item, movements })}
                        />
                      </section>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="routine-add-days">
            <button
              type="button"
              className="pulse-button tonal small routine-add"
              disabled={!canAddSplitDay(value.days) || types.loading}
              onClick={() => {
                const type = types.types.find((t) => !t.archived);
                if (type) addDay({ workout_type_id: type.id, workout_type: type, movements: [] });
              }}
            >
              <Icon name="plus" />
              Add workout day
            </button>
            <button
              type="button"
              className="pulse-button tonal small routine-add"
              disabled={!canAddSplitDay(value.days)}
              onClick={() => addDay({ workout_type_id: null, workout_type: null, movements: [] })}
            >
              <Icon name="plus" />
              Add rest day
            </button>
          </div>
          <details className="split-new-type">
            <summary>New workout type</summary>
            <div>
              <input
                aria-label="Workout type name"
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    event.currentTarget.parentElement?.querySelector('button')?.click();
                  }
                }}
                maxLength={40}
                value={typeName}
                onChange={(event) => setTypeName(event.target.value)}
                placeholder="e.g. Full body A"
              />
              <button
                type="button"
                className="pulse-button tonal small"
                disabled={addingType || !typeName.trim()}
                onClick={() =>
                  void (async () => {
                    const taken = splitTypeNameError(typeName, types.types);
                    if (taken) {
                      setValidation(taken);
                      return;
                    }
                    setAddingType(true);
                    setValidation(null);
                    try {
                      const created = await api.createWorkoutType({
                        name: typeName.trim(),
                        color: NEW_WORKOUT_TYPE_COLOR,
                      });
                      types.applySaved([...types.types, created]);
                      if (canAddSplitDay(value.days))
                        addDay({
                          workout_type_id: created.id,
                          workout_type: created,
                          movements: [],
                        });
                      setTypeName('');
                    } catch (reason) {
                      setValidation(failure(reason));
                    } finally {
                      setAddingType(false);
                    }
                  })()
                }
              >
                {addingType ? 'Adding…' : 'Add type'}
              </button>
            </div>
          </details>
        </fieldset>
      </form>
      {sheetOpen && focusRow && (
        <SplitMuscleSheet
          row={focusRow}
          days={creditDays}
          dayName={(index) => splitDayName(value.days[index], types.types)}
          dayColour={(index) => dayColour(value.days[index], types.types) ?? 'var(--p-deemph)'}
          onPlan={plan}
          onShow={showInSplit}
          onClose={() => {
            setSheetOpen(false);
            setSelected(null);
          }}
        />
      )}
      {guide && (
        <GuideCoach
          step={editorCoachStep()}
          index={splitEditorIndex(guide, guideStep)}
          total={guide.total}
          onBack={editorBack()}
          onExit={() => exitGuide('split')}
        />
      )}
      {discardQuestion}
    </PopupDialog>
  );

  function editorBack(): (() => void) | undefined {
    const previous = splitEditorPreviousStage(guide, guideStep);
    if (previous) return () => setGuideStep(previous);
    return changed ? undefined : onClose;
  }

  function editorCoachStep(): CoachStep {
    const unit = musclePreferences?.preferred_weight_unit ?? 'kg';
    return coachStep(
      splitEditorCoach(
        guideStep,
        guide,
        value,
        guideFacts?.lift,
        (kg) => formatWeight(kg, unit, 1),
        inUse,
      ),
      () => setGuideStep(splitEditorNextStage(guideStep)),
    );
  }
}

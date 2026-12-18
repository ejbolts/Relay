import { useTips } from './Tips';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api';
import {
  invalidateRevisionCache,
  peekRevisionCached,
  readRevisionCached,
} from './revisionReadCache';
import { useWeightUnit } from './trainingPreferencesContext';
import type {
  CardioOverview,
  CardioSession,
  CardioSessionInput,
  Exercise,
  PersonalRecord,
} from './types';
import {
  cardioExerciseFor,
  cardioMetricFields,
  cardioSessionPayload,
  emptyCardioSession,
  hasCardioMetrics,
} from './cardioForm';
import { cardioSessionUpdateFromScan } from './cardioScreenshot';
import { savedCardioRecordsToast } from './cardioRecords';
import { InlineConfirmButton } from './InlineConfirmButton';
import { CardioTrendCard } from './CardioTrendCard';
import { groupCardioHistory } from './cardioTrend';
import {
  CARDIO_HISTORY_FILTERS,
  CARDIO_HISTORY_WEEKS_PER_PAGE,
  cardioSessionContextLabel,
  cardioSessionEnergy,
  cardioDeletion,
  cardioSessionPerformance,
  cardioSessionsPerWorkout,
  filterCardioHistory,
  type CardioDeletion,
  type CardioHistoryFilter,
} from './cardioHistory';
import { CardioMetricsEditor } from './CardioMetricsEditor';
import { CardioZoneSettings } from './CardioZoneSettings';
import { DEFAULT_CARDIO_PREFERENCES } from './cardioZones';
import { PaginationControls } from './PaginationControls';
import { Icon } from './Icon';
import { WorkoutShareCard } from './WorkoutShareCard';
import { useWorkoutShareReminder } from './useWorkoutShareReminder';
import { useToast } from './Toast';
import { cardioWorkoutForSharing } from './workoutCard';
import { weekStartDayFrom } from './trainingSummary';
import { localDate } from './utils';
import { numberOrNull, prettyDate } from './appShared';
import { LoadingState } from './LoadingState';

function ScanningLabel() {
  return (
    <span className="scanning-label">
      <span className="scanning-spinner" aria-hidden="true" />
      Scanning
    </span>
  );
}

export function CardioScreen({
  initialActivity,
  dataRevision,
  exercises,
  onDataChange,
  onOpenWorkout,
  onEditWorkout = onOpenWorkout,
}: {
  initialActivity?: string;
  dataRevision: string | null;
  exercises: Exercise[];
  onDataChange: () => Promise<void>;
  onOpenWorkout: (workoutId: string) => void;
  /** Opens the workout a session was logged in, in the workout editor. */
  onEditWorkout?: (workoutId: string) => void;
}) {
  const tips = useTips();
  const cardioExercises = useMemo(
    () => exercises.filter((exercise) => exercise.kind === 'cardio'),
    [exercises],
  );
  const weightUnit = useWeightUnit();
  const today = localDate();
  const cardioCacheKey = `cardio-overview:${today}`;
  const empty = emptyCardioSession(cardioExercises, today);
  const [overview, setOverview] = useState<CardioOverview | null>(
    () => peekRevisionCached<CardioOverview>(cardioCacheKey, dataRevision) ?? null,
  );
  const [zoneSettingsOpen, setZoneSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<CardioSessionInput>(empty);
  const [metricSession, setMetricSession] = useState<CardioSession | null>(null);
  const [cardioSharing, setCardioSharing] = useState<CardioSession | null>(null);
  const [shareReminder] = useWorkoutShareReminder();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<{ message: string; warning: boolean } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<CardioHistoryFilter>('all');
  const [historyPage, setHistoryPage] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const cardioFormRef = useRef<HTMLElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  const loadRequestRef = useRef(0);
  useEffect(() => {
    if (!editingId) return;
    const frame = window.requestAnimationFrame(() =>
      cardioFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [editingId]);
  const load = useCallback(
    (force = false) => {
      const requestId = ++loadRequestRef.current;
      return readRevisionCached(cardioCacheKey, dataRevision, () => api.cardioOverview(), {
        force,
      })
        .then((next) => {
          if (requestId === loadRequestRef.current) setOverview(next);
        })
        .catch((reason) => {
          if (requestId === loadRequestRef.current) {
            setError(reason instanceof Error ? reason.message : 'Could not load cardio.');
          }
        });
    },
    [cardioCacheKey, dataRevision],
  );
  useEffect(() => {
    let cancelled = false;
    let networkAnswered = false;
    if (peekRevisionCached<CardioOverview>(cardioCacheKey, dataRevision) === undefined) {
      void api.saved
        ?.cardioOverview?.()
        .then((saved) => {
          if (!cancelled && !networkAnswered && saved) setOverview((current) => current ?? saved);
        })
        .catch(() => undefined);
    }
    void load().then(() => {
      networkAnswered = true;
    });
    const reloadPreferences = () => {
      invalidateRevisionCache('cardio-overview');
      void load(true);
    };
    window.addEventListener('training-preferences-updated', reloadPreferences);
    return () => {
      cancelled = true;
      window.removeEventListener('training-preferences-updated', reloadPreferences);
    };
  }, [cardioCacheKey, dataRevision, load]);
  const allSessions = overview?.sessions;
  const weekStartDay = weekStartDayFrom(overview?.current_week.week_start);
  const [activity, setActivity] = useState(initialActivity);
  const filteredSessions = useMemo(
    () =>
      filterCardioHistory(allSessions ?? [], historyFilter).filter(
        (session) => !activity || session.activity_type === activity,
      ),
    [allSessions, historyFilter, activity],
  );
  const loaded = !!allSessions;
  useEffect(() => {
    if (activity && loaded) historyRef.current?.scrollIntoView({ block: 'start' });
  }, [activity, loaded]);
  const allHistoryGroups = useMemo(
    () => groupCardioHistory(filteredSessions, weekStartDay),
    [filteredSessions, weekStartDay],
  );
  const historyPageCount = Math.max(
    1,
    Math.ceil(allHistoryGroups.length / CARDIO_HISTORY_WEEKS_PER_PAGE),
  );
  const currentHistoryPage = Math.min(historyPage, historyPageCount);
  const historyGroups = allHistoryGroups.slice(
    (currentHistoryPage - 1) * CARDIO_HISTORY_WEEKS_PER_PAGE,
    currentHistoryPage * CARDIO_HISTORY_WEEKS_PER_PAGE,
  );
  // Sessions per workout: deleting a session deletes its workout only when that is all it holds.
  const sessionsPerWorkout = useMemo(
    () => cardioSessionsPerWorkout(allSessions ?? []),
    [allSessions],
  );

  useEffect(() => {
    setHistoryPage((page) => Math.min(page, historyPageCount));
  }, [historyPageCount]);
  async function importScreenshot(file: File) {
    if (scanning) return;
    setError(null);
    setScanStatus(null);
    setScanning(true);
    try {
      const scan = await api.scanCardioScreenshot(file);
      tips.learn('cardio');
      const { update, warning } = cardioSessionUpdateFromScan(scan, cardioExercises);
      setDraft((current) => ({ ...current, ...update }));
      const scanned = scan.fields_found.join(', ');
      setScanStatus({
        message: `Scanned ${scanned}.${warning ? ` ${warning}` : ''} Review the fields below, then add the session.`,
        warning: Boolean(warning),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not scan that screenshot.');
    } finally {
      setScanning(false);
    }
  }
  async function save() {
    if (saving) return;
    setError(null);
    try {
      if (!editingId && !draft.exercise_id) {
        setError('Choose a cardio exercise.');
        return;
      }
      const payload = cardioSessionPayload(draft);
      setSaving(true);
      if (editingId) {
        await api.updateCardio(editingId, payload);
        toast.show('Cardio saved');
      } else {
        const saved = await api.createCardio(payload);
        if (!scanStatus) tips.event('manual-cardio', 'cardio', 2);
        const share = {
          label: 'Share card',
          run: () => {
            toast.dismiss();
            setCardioSharing(saved);
          },
        };
        // A session logged with an exercise is saved as a workout, which can set cardio PRs.
        const records = saved.source_workout_id
          ? await api
              .listPersonalRecords({ workoutId: saved.source_workout_id })
              .catch(() => [] as PersonalRecord[])
          : [];
        const celebration = savedCardioRecordsToast(records);
        toast.show(
          celebration
            ? {
                ...celebration,
                variant: 'celebrate',
                dismissLabel: 'Dismiss personal record popup',
                action: shareReminder ? share : undefined,
              }
            : shareReminder
              ? { message: 'Workout saved', action: share }
              : 'Cardio saved',
        );
      }
      setDraft(empty);
      setScanStatus(null);
      setEditingId(null);
      setFormOpen(false);
      invalidateRevisionCache('cardio-overview');
      await onDataChange();
      await load(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save cardio.');
    } finally {
      setSaving(false);
    }
  }
  async function remove(deletion: CardioDeletion) {
    try {
      // A session logged on its own is saved as a cardio-only workout; deleting it deletes that.
      if (deletion.kind === 'workout') await api.deleteWorkout(deletion.id);
      else await api.deleteCardio(deletion.id);
      invalidateRevisionCache('cardio-overview');
      await onDataChange();
      await load(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not delete cardio.');
    }
  }
  if (!overview) return <LoadingState />;
  const week = overview.current_week;
  const zonesSet = Boolean(overview.cardio_preferences?.heart_rate_zones.length);
  return (
    <div className="cardio-screen">
      {cardioSharing && (
        <WorkoutShareCard
          workout={cardioWorkoutForSharing(cardioSharing)}
          records={0}
          onClose={() => setCardioSharing(null)}
        />
      )}
      {zoneSettingsOpen && (
        <CardioZoneSettings
          preferences={overview.cardio_preferences ?? DEFAULT_CARDIO_PREFERENCES}
          onClose={() => setZoneSettingsOpen(false)}
          onSaved={async () => {
            await onDataChange();
            await load();
          }}
        />
      )}
      {error && <p className="inline-error">{error}</p>}
      {metricSession && (
        <CardioMetricsEditor
          key={metricSession.id}
          session={metricSession}
          onClose={() => setMetricSession(null)}
          onSave={async (metrics) => {
            await api.updateCardioMetrics(metricSession.id, metrics);
            await onDataChange();
            await load();
          }}
        />
      )}
      {!formOpen && !editingId ? (
        <div className="cardio-page-actions">
          <button
            type="button"
            className="pulse-button primary"
            onClick={() => {
              setError(null);
              setFormOpen(true);
            }}
          >
            <Icon name="plus" />
            Log session
          </button>
          <button
            type="button"
            className="pulse-button secondary"
            aria-label="Import screenshot"
            onClick={() => {
              setError(null);
              setFormOpen(true);
              requestAnimationFrame(() =>
                cardioFormRef.current
                  ?.querySelector<HTMLInputElement>('input[type="file"]')
                  ?.click(),
              );
            }}
          >
            <Icon name="camera" />
            Import screenshot
          </button>
        </div>
      ) : (
        <section className="panel cardio-form" ref={cardioFormRef}>
          <h2>{editingId ? 'Edit cardio session' : 'Log cardio session'}</h2>
          <div className="cardio-screenshot-import">
            <div className="cardio-screenshot-copy">
              <strong>Import workout screenshot</strong>
              <small>
                OCR fills the form for review. Calories always come from Active Calories; Total
                Calories are ignored.
              </small>
            </div>
            <label className={scanning ? 'disabled' : ''}>
              {scanning ? <ScanningLabel /> : 'Choose screenshot'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                disabled={scanning}
                aria-label="Upload workout screenshot"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void importScreenshot(file);
                }}
              />
            </label>
          </div>
          {scanStatus && (
            <p
              className={`cardio-scan-status${scanStatus.warning ? ' warning' : ''}`}
              role="status"
            >
              {scanStatus.message}
            </p>
          )}
          <div className="cardio-fields">
            <label>
              Date
              <input
                type="date"
                value={draft.session_date}
                onChange={(event) => setDraft({ ...draft, session_date: event.target.value })}
              />
            </label>
            <label>
              Activity
              <select
                value={draft.exercise_id ?? ''}
                disabled={cardioExercises.length === 0}
                onChange={(event) => {
                  const exercise = cardioExercises.find((item) => item.id === event.target.value);
                  setDraft({
                    ...draft,
                    exercise_id: exercise?.id ?? null,
                    activity_type: exercise?.name ?? '',
                  });
                }}
              >
                {cardioExercises.length === 0 && <option value="">No cardio exercises</option>}
                {cardioExercises.map((exercise) => (
                  <option key={exercise.id} value={exercise.id}>
                    {exercise.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Minutes
              <input
                type="number"
                min="1"
                inputMode="numeric"
                value={draft.duration_minutes}
                onChange={(event) =>
                  setDraft({ ...draft, duration_minutes: Number(event.target.value) })
                }
              />
            </label>
            {cardioMetricFields(draft.activity_type).map(
              ({ key, label, min, max, step, placeholder }) => (
                <label key={key}>
                  {key === 'calories_kcal' ? 'Calories burned (kcal)' : label}
                  <input
                    type="number"
                    min={min}
                    max={max}
                    step={step}
                    inputMode={step === 1 ? 'numeric' : 'decimal'}
                    value={draft[key] ?? ''}
                    onChange={(event) =>
                      setDraft({ ...draft, [key]: numberOrNull(event.target.value) })
                    }
                    placeholder={
                      key === 'calories_kcal'
                        ? 'e.g. 350'
                        : key === 'average_heart_rate_bpm'
                          ? 'e.g. 142'
                          : (placeholder ?? 'Optional')
                    }
                  />
                </label>
              ),
            )}
          </div>
          <p className="cardio-calorie-hint">
            Performance metrics are optional. For calories, prefer your watch or machine’s active
            calorie estimate.
          </p>
          <textarea
            value={draft.notes ?? ''}
            onChange={(event) => setDraft({ ...draft, notes: event.target.value || null })}
            placeholder="Notes"
          />
          <button className="primary-action" disabled={saving} onClick={() => void save()}>
            {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add cardio session'}
          </button>
          <button
            type="button"
            className="pulse-button secondary cardio-form-cancel"
            disabled={saving}
            onClick={() => {
              setEditingId(null);
              setFormOpen(false);
              setDraft(empty);
              setError(null);
              setScanStatus(null);
            }}
          >
            {editingId ? 'Cancel edit' : 'Cancel'}
          </button>
        </section>
      )}
      <CardioTrendCard overview={overview} today={today} />
      <section className="pulse-card cardio-history" ref={historyRef}>
        <div className="cardio-history-header">
          <h2>History</h2>
          <div
            className="segmented-control cardio-history-filters"
            role="group"
            aria-label="Filter cardio history"
          >
            {CARDIO_HISTORY_FILTERS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={historyFilter === value}
                onClick={() => {
                  setHistoryFilter(value);
                  setHistoryPage(1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {activity && (
          <button
            type="button"
            className="pulse-button secondary small"
            aria-label={`Clear ${activity} filter`}
            onClick={() => {
              setActivity(undefined);
              setHistoryPage(1);
            }}
          >
            {activity} &times;
          </button>
        )}
        {filteredSessions.length === 0 && (
          <p className="cardio-history-empty">No cardio sessions match this filter.</p>
        )}
        {historyGroups.map((group) => (
          <section className="cardio-history-week" key={group.start}>
            <h3>
              Week of {prettyDate(group.start)}
              <span>
                {group.sessions.reduce((total, item) => total + item.duration_minutes, 0)} min
              </span>
            </h3>
            {group.sessions.map((session, index) => {
              const linked = session.source_workout_id;
              // A session inside a strength workout, or sharing one, is removed in that workout.
              const deletion = cardioDeletion(session, sessionsPerWorkout);
              return (
                <details
                  className={`cardio-history-row${index > 0 && group.sessions[index - 1].session_date !== session.session_date ? ' cardio-history-new-day' : ''}`}
                  key={session.id}
                >
                  <summary>
                    <span className="cardio-activity-icon">
                      <Icon name="pulse" />
                    </span>
                    <span className="cardio-history-row-title">
                      <strong>{session.activity_type}</strong>
                      <small>
                        {prettyDate(session.session_date)} · {cardioSessionContextLabel(session)}
                      </small>
                    </span>
                    <span className="cardio-history-row-minutes">
                      {session.duration_minutes} min
                    </span>
                    <Icon name="chevron-down" />
                  </summary>
                  <div className="cardio-history-row-content">
                    <small className="cardio-session-energy">
                      {cardioSessionEnergy(session, weightUnit)}
                    </small>
                    <small className="cardio-session-performance">
                      {cardioSessionPerformance(session)}
                    </small>
                  </div>
                  <div className="cardio-session-actions">
                    <button
                      type="button"
                      className="pulse-button secondary small"
                      onClick={() => setCardioSharing(session)}
                    >
                      Share card
                    </button>
                    <button
                      type="button"
                      className="pulse-button secondary small"
                      onClick={() => setMetricSession(session)}
                      aria-label={`Edit performance metrics for ${session.activity_type} on ${session.session_date}`}
                    >
                      {hasCardioMetrics(session) ? 'Edit metrics' : 'Log metrics'}
                    </button>
                    <button
                      type="button"
                      className="pulse-button secondary small"
                      aria-label={
                        linked
                          ? `Edit ${session.activity_type} on ${session.session_date} in its workout`
                          : undefined
                      }
                      onClick={() => {
                        if (linked) {
                          onEditWorkout(linked);
                          return;
                        }
                        setEditingId(session.id);
                        setDraft({
                          ...session,
                          exercise_id: cardioExerciseFor(session.activity_type, cardioExercises),
                        });
                      }}
                    >
                      Edit
                    </button>
                    {deletion && (
                      <InlineConfirmButton
                        className="pulse-button danger-soft small"
                        label="Delete"
                        confirmLabel="Delete session"
                        onConfirm={() => remove(deletion)}
                      />
                    )}
                  </div>
                </details>
              );
            })}
          </section>
        ))}
        <PaginationControls
          currentPage={currentHistoryPage}
          totalPages={historyPageCount}
          onPageChange={setHistoryPage}
          label="cardio history"
          scrollTarget={historyRef}
        />
      </section>
      <section className="pulse-card cardio-goals-summary" aria-labelledby="cardio-goals-title">
        <header>
          <h2 id="cardio-goals-title">Weekly zone goals</h2>
          <button
            type="button"
            className="pulse-button link small cardio-goals-edit"
            aria-label={zonesSet ? 'Edit heart-rate zones and goals' : 'Set heart-rate zones'}
            onClick={() => setZoneSettingsOpen(true)}
          >
            {zonesSet ? 'Edit' : 'Set zones'}
          </button>
        </header>
        <ul className="cardio-goal-list">
          {(overview.goal_weeks ?? [{ zone: 2, ...week }]).map((goal) => {
            const range = overview.cardio_preferences?.heart_rate_zones.find(
              (item) => item.zone === goal.zone,
            );
            return (
              <li key={goal.zone} className={goal.complete ? 'complete' : undefined}>
                <span>
                  <strong>Zone {goal.zone}</strong>
                  {range && (
                    <small>
                      {range.min_bpm}–{range.max_bpm} bpm
                    </small>
                  )}
                </span>
                {zonesSet ? (
                  <span>
                    <b>
                      {goal.completed_minutes} / {goal.goal_minutes} min
                    </b>
                    <small>
                      {goal.complete ? 'Goal reached' : `${goal.remaining_minutes} min to go`}
                    </small>
                  </span>
                ) : (
                  // Sessions get a zone from heart-rate ranges, so progress waits for them.
                  <span>
                    <b>– / {goal.goal_minutes} min</b>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

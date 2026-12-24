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
  TrackedWorkout,
} from './types';
import {
  CARDIO_DURATION,
  cardioExerciseFor,
  cardioMetricFields,
  cardioSessionPayload,
  emptyCardioSession,
  hasCardioMetrics,
  type CardioMetricKey,
} from './cardioForm';
import { cardioSessionUpdateFromScan } from './cardioScreenshot';
import {
  CARDIO_NOTES_MAX,
  cardioFormMetricErrors,
  cardioFormProblem,
  cardioSessionsOf,
  isDeviceCardio,
  withWaitingCardio,
} from './cardioWorkout';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import { pendingWorkoutPreview } from './pendingWorkoutPreview';
import { InlineConfirmButton } from './InlineConfirmButton';
import { CardioTrendCard } from './CardioTrendCard';
import { groupCardioHistory } from './cardioTrend';
import {
  CARDIO_HISTORY_WEEKS_PER_PAGE,
  cardioSessionContextLabel,
  cardioSessionEnergy,
  cardioDeletion,
  cardioSessionPerformance,
  cardioSessionsPerWorkout,
  type CardioDeletion,
} from './cardioHistory';
import { CardioMetricsEditor } from './CardioMetricsEditor';
import { CardioZoneSettings } from './CardioZoneSettings';
import { DEFAULT_CARDIO_PREFERENCES } from './cardioZones';
import { PaginationControls } from './PaginationControls';
import { Icon } from './Icon';
import { WorkoutShareCard } from './lazyScreens';
import { useWorkoutShareReminder } from './useWorkoutShareReminder';
import { useToast } from './Toast';
import { cardioWorkoutForSharing } from './workoutCard';
import { weekStartDayFrom } from './trainingSummary';
import { localDate } from './utils';
import { numberOrNull, prettyDate } from './appShared';
import { LoadingState } from './LoadingState';
import { ExerciseIcon } from './ExerciseIcon';
import { RANGE_LABELS } from './appShared';
import { TIME_RANGE_OPTIONS, type TimeRange } from './dateRanges';
import {
  cardioLibrary,
  cardioMinutesPerWeek,
  cardioRangeWeeks,
  cardioRecords,
  cardioWeekStrip,
} from './cardioLibrary';

function ScanningLabel() {
  return (
    <span className="scanning-label">
      <span className="scanning-spinner" aria-hidden="true" />
      Scanning
    </span>
  );
}

/**
 * Which part of cardio to show. Cardio has no section of its own: `week` is the strip at the top
 * of Sessions, `log` the form opened from it or the exercise library's + menu, `trend` the
 * all-cardio trend and zone goals, and `machine` a cardio exercise's page in Exercises.
 */
export type CardioView = 'week' | 'log' | 'trend' | 'machine';

const NO_WORKOUTS: TrackedWorkout[] = [];
/** The log form shows none of the account's sessions, so it opens without them, offline too. */
const NO_CARDIO: CardioOverview = {
  preferences: {
    preferred_weight_unit: 'kg',
    week_start: 'monday',
    zone2_goal_minutes: 0,
    weekly_muscle_set_goal: 0,
  },
  current_week: {
    week_start: '',
    week_end: '',
    goal_minutes: 0,
    completed_minutes: 0,
    remaining_minutes: 0,
    percentage: 0,
    complete: false,
  },
  previous_weeks: [],
  sessions: [],
  energy_periods: [],
};

const shortDay = (value: string) =>
  new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function CardioScreen({
  view,
  machine,
  screenshot,
  dataRevision,
  exercises,
  workouts = NO_WORKOUTS,
  onSaveSession,
  onDataChange,
  onOpenWorkout,
  onEditWorkout = onOpenWorkout,
  onLog,
  onTrend,
  onClose,
  onShare,
}: {
  view: CardioView;
  /** The exercise library row a machine page shows. */
  machine?: Exercise;
  /** A screenshot picked from the + menu, scanned into the log form. */
  screenshot?: File | null;
  dataRevision: string | null;
  exercises: Exercise[];
  /** Loaded workouts, with the ones this device has not sent yet: their cardio counts at once. */
  workouts?: TrackedWorkout[];
  /**
   * Stores a new session on this device and sends it from there, however long that takes. The id
   * tells the server a repeat from another session. Throws when it could not be stored.
   */
  onSaveSession?: (session: CardioSessionInput, sessionId: string) => FinishedWorkout;
  onDataChange: () => Promise<void>;
  onOpenWorkout: (workoutId: string) => void;
  /** Opens the workout a session was logged in, in the workout editor. */
  onEditWorkout?: (workoutId: string) => void;
  /** The week strip's Log cardio and Cardio trend. */
  onLog?: () => void;
  onTrend?: () => void;
  /** Leaves the log form once it is saved or cancelled. */
  onClose?: () => void;
  /** Opens a session's share card where it outlives this view, such as a closed log form. */
  onShare?: (session: CardioSession) => void;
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
  const [loaded, setOverview] = useState<CardioOverview | null>(
    () => peekRevisionCached<CardioOverview>(cardioCacheKey, dataRevision) ?? null,
  );
  const overview = useMemo(
    () => (view === 'log' ? NO_CARDIO : loaded && withWaitingCardio(loaded, workouts, today)),
    [loaded, today, view, workouts],
  );
  const [zoneSettingsOpen, setZoneSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<CardioSessionInput>(empty);
  const [metricSession, setMetricSession] = useState<CardioSession | null>(null);
  const [ownSharing, setCardioSharing] = useState<CardioSession | null>(null);
  const shareSession = onShare ?? setCardioSharing;
  const cardioSharing = onShare ? null : ownSharing;
  const [shareReminder] = useWorkoutShareReminder();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState<{ message: string; warning: boolean } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [actionError, setError] = useState<string | null>(null);
  const [metricErrors, setMetricErrors] = useState<Partial<Record<CardioMetricKey, string>>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const formOpen = view === 'log';
  // A session can be logged without the overview, so its failure says nothing about the form.
  const error = actionError ?? (formOpen ? null : loadError);
  // One filled-in form is one session, however often Add is tapped or the save is sent.
  const sessionId = useRef<string>(undefined);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const savedDraft = useRef<CardioSessionInput>(undefined);
  const [range, setRange] = useState<TimeRange>('3m');
  const [selectedWeek, setSelectedWeek] = useState<string | null>(null);
  const cardioFormRef = useRef<HTMLElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  const loadRequestRef = useRef(0);
  useEffect(() => {
    if (!editingId) return;
    const frame = window.requestAnimationFrame(() =>
      cardioFormRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }),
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
          if (requestId !== loadRequestRef.current) return;
          setOverview(next);
          setLoadError(null);
        })
        .catch((reason) => {
          if (requestId === loadRequestRef.current) {
            setLoadError(reason instanceof Error ? reason.message : 'Could not load cardio.');
          }
        });
    },
    [cardioCacheKey, dataRevision],
  );
  useEffect(() => {
    if (formOpen) return;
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
  }, [cardioCacheKey, dataRevision, formOpen, load]);
  const allSessions = overview?.sessions;
  const weekStartDay = weekStartDayFrom(overview?.current_week.week_start);
  const machineId = view === 'machine' ? machine?.id : undefined;
  const filteredSessions = useMemo(
    () =>
      machineId ? (cardioLibrary(exercises, allSessions ?? []).sessions.get(machineId) ?? []) : [],
    [allSessions, exercises, machineId],
  );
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
  const scannedScreenshot = useRef<File | null>(null);
  useEffect(() => {
    if (!screenshot || scannedScreenshot.current === screenshot) return;
    scannedScreenshot.current = screenshot;
    void importScreenshot(screenshot);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each picked file is scanned once
  }, [screenshot]);
  /** The error stays until the answer is there, so its button keeps the keyboard focus. */
  async function retryLoad() {
    setRetrying(true);
    await load(true);
    setRetrying(false);
  }
  const problem = error && (
    <p ref={errorRef} className="inline-error" role="alert">
      {error}
      {!actionError && (
        <button
          type="button"
          className="pulse-button secondary small"
          aria-disabled={retrying}
          aria-busy={retrying}
          onClick={retrying ? undefined : () => void retryLoad()}
        >
          Retry
        </button>
      )}
    </p>
  );
  if (!overview && loadError && !formOpen && view !== 'week')
    return <div className="cardio-screen">{problem}</div>;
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
  /** Add is at the end of the form and the message above it, so go to the message. */
  function showProblem(message: string) {
    setError(message);
    window.requestAnimationFrame(() => errorRef.current?.scrollIntoView({ block: 'center' }));
  }
  /** Keeps a new session on this device, to be sent now or once Relay can be reached. */
  function saveNew() {
    // The form can still take a second tap before it has closed or cleared.
    if (!onSaveSession || savedDraft.current === draft) return;
    const problem = cardioFormProblem(draft);
    const outOfRange = cardioFormMetricErrors(draft);
    setMetricErrors(outOfRange);
    if (problem) {
      showProblem(problem);
      return;
    }
    if (Object.keys(outOfRange).length) {
      setError('Check the marked fields.');
      // The marked one can be off the screen.
      window.requestAnimationFrame(() =>
        cardioFormRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    sessionId.current ??= crypto.randomUUID();
    let finished: FinishedWorkout;
    try {
      finished = onSaveSession(cardioSessionPayload(draft), sessionId.current);
    } catch (reason) {
      showProblem(reason instanceof Error ? reason.message : 'Could not save cardio.');
      return;
    }
    savedDraft.current = draft;
    sessionId.current = undefined;
    if (!scanStatus) tips.event('manual-cardio', 'cardio', 2);
    const preview = pendingWorkoutPreview(finished.pendingSave, exercises, []);
    const [session] = preview ? cardioSessionsOf(preview) : [];
    // Personal records follow in their own toast once the server has worked them out.
    toast.show({
      message: navigator.onLine ? 'Cardio saved' : 'Cardio saved on this device',
      ...(shareReminder &&
        session && {
          action: {
            label: 'Share card',
            run: () => {
              toast.dismiss();
              shareSession(session);
            },
          },
        }),
    });
    setDraft(empty);
    setScanStatus(null);
    onClose?.();
  }
  async function save() {
    if (saving) return;
    setError(null);
    if (!editingId) {
      saveNew();
      return;
    }
    try {
      setSaving(true);
      await api.updateCardio(editingId, cardioSessionPayload(draft));
      toast.show('Cardio saved');
      setDraft(empty);
      setScanStatus(null);
      setEditingId(null);
      if (formOpen) onClose?.();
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
  if (!overview) return view === 'week' ? null : <LoadingState />;
  const week = overview.current_week;
  const zonesSet = Boolean(overview.cardio_preferences?.heart_rate_zones.length);

  if (view === 'week') {
    const strip = cardioWeekStrip(overview, today);
    if (!strip) return null;
    const goal = strip.zone2;
    return (
      <section className="pulse-card cardio-week-strip" aria-labelledby="cardio-week-strip-title">
        <div className="cardio-week-strip-head">
          <div>
            <h2 id="cardio-week-strip-title">Cardio this week</h2>
            <p className="cardio-week-strip-value">
              <strong className="num">{strip.minutes}</strong>{' '}
              <small>
                min · {strip.sessions} {strip.sessions === 1 ? 'session' : 'sessions'}
              </small>
            </p>
          </div>
          <button type="button" className="pulse-button primary small" onClick={onLog}>
            <Icon name="plus" />
            Log cardio
          </button>
        </div>
        {goal && (
          <div className="cardio-week-strip-goal">
            <span>Zone 2</span>
            <b className="num">
              {zonesSet ? goal.completed_minutes : '–'} / {goal.goal_minutes} min
            </b>
            {zonesSet && (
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
          </div>
        )}
        <button type="button" className="cardio-week-strip-trend" onClick={onTrend}>
          Cardio trend
          <Icon name="chevron-right" />
        </button>
      </section>
    );
  }

  const sharing = cardioSharing && (
    <WorkoutShareCard
      workout={cardioWorkoutForSharing(cardioSharing)}
      records={0}
      onClose={() => setCardioSharing(null)}
    />
  );
  const zoneSettings = zoneSettingsOpen && (
    <CardioZoneSettings
      preferences={overview.cardio_preferences ?? DEFAULT_CARDIO_PREFERENCES}
      onClose={() => setZoneSettingsOpen(false)}
      onSaved={async () => {
        await onDataChange();
        await load();
      }}
    />
  );
  const metricsEditor = metricSession && (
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
  );
  const form = (formOpen || editingId) && (
    <section className="panel cardio-form" ref={cardioFormRef}>
      {/* The log page's title names the form; an edit on a machine's page needs its own. */}
      {editingId && <h2>Edit cardio session</h2>}
      <div className="cardio-screenshot-import">
        <div className="cardio-screenshot-copy">
          <strong>Import workout screenshot</strong>
          <small>
            OCR fills the form for review. Calories always come from Active Calories; Total Calories
            are ignored.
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
        <p className={`cardio-scan-status${scanStatus.warning ? ' warning' : ''}`} role="status">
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
            min={CARDIO_DURATION.min}
            max={CARDIO_DURATION.max}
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
                aria-invalid={Boolean(metricErrors[key]) || undefined}
                aria-describedby={metricErrors[key] ? `cardio-${key}-error` : undefined}
                onChange={(event) => {
                  setDraft({ ...draft, [key]: numberOrNull(event.target.value) });
                  if (metricErrors[key]) setMetricErrors({ ...metricErrors, [key]: undefined });
                }}
                placeholder={
                  key === 'calories_kcal'
                    ? 'e.g. 350'
                    : key === 'average_heart_rate_bpm'
                      ? 'e.g. 142'
                      : (placeholder ?? 'Optional')
                }
              />
              {metricErrors[key] && (
                <span id={`cardio-${key}-error`} className="cardio-field-error" role="alert">
                  {metricErrors[key]}
                </span>
              )}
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
        maxLength={CARDIO_NOTES_MAX}
      />
      <button className="primary-action" disabled={saving} onClick={() => void save()}>
        {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add cardio session'}
      </button>
      <button
        type="button"
        className="pulse-button secondary cardio-form-cancel"
        disabled={saving}
        onClick={() => {
          const leaving = formOpen && !editingId;
          setEditingId(null);
          setDraft(empty);
          setError(null);
          setMetricErrors({});
          setScanStatus(null);
          if (leaving) onClose?.();
        }}
      >
        {editingId ? 'Cancel edit' : 'Cancel'}
      </button>
    </section>
  );

  if (view === 'log') {
    return (
      <div className="cardio-screen">
        {sharing}
        {problem}
        {form}
      </div>
    );
  }

  if (view === 'trend') {
    return (
      <div className="cardio-screen">
        {zoneSettings}
        {problem}
        <CardioTrendCard overview={overview} today={today} />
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

  // A cardio exercise's page: minutes per week, records and its sessions.
  const months = TIME_RANGE_OPTIONS.find((option) => option.value === range)!.months;
  const weeks = cardioMinutesPerWeek(
    filteredSessions,
    weekStartDay,
    today,
    cardioRangeWeeks(months),
  );
  const selectedIndex = Math.max(
    0,
    weeks.findIndex((item) => item.start === selectedWeek),
  );
  const shownIndex =
    selectedWeek && weeks[selectedIndex]?.start === selectedWeek ? selectedIndex : weeks.length - 1;
  const shown = weeks[shownIndex];
  const before = weeks[shownIndex - 1];
  const difference = before ? shown.minutes - before.minutes : null;
  const most = Math.max(1, ...weeks.map((item) => item.minutes));
  // Long ranges label a few weeks so the dates stay readable.
  const labelEvery = Math.max(1, Math.ceil(weeks.length / 6));
  const records = cardioRecords(machine?.name ?? '', filteredSessions);
  return (
    <div className="cardio-screen cardio-machine-page">
      {sharing}
      {metricsEditor}
      {problem}
      {form}
      <section
        className="pulse-card exercise-progress-chart cardio-minutes-card"
        aria-label="Minutes per week"
      >
        <div className="progress-hero">
          <div className="progress-hero-summary" aria-live="polite" aria-atomic="true">
            <strong className="progress-hero-value">
              {shown.minutes}
              <small>min</small>
            </strong>
            <p className="progress-hero-caption">
              {shown.start === week.week_start ? 'This week' : `Week of ${shortDay(shown.start)}`} ·{' '}
              {shown.sessions} {shown.sessions === 1 ? 'session' : 'sessions'}
            </p>
            {difference !== null && (
              <p
                className={`progress-delta ${difference > 0 ? 'up' : difference < 0 ? 'down' : ''}`}
              >
                {difference !== 0 && <Icon name={difference > 0 ? 'up' : 'down'} />}
                {difference === 0
                  ? 'No change'
                  : `${difference > 0 ? '+' : '−'}${Math.abs(difference)} min`}{' '}
                vs previous week
              </p>
            )}
          </div>
          {machine && <ExerciseIcon exercise={machine} />}
        </div>
        <div className="range-chips" role="tablist" aria-label="Minutes per week range">
          {TIME_RANGE_OPTIONS.map((option) => (
            <button
              type="button"
              role="tab"
              key={option.value}
              aria-selected={range === option.value}
              aria-label={option.label}
              className={range === option.value ? 'active' : ''}
              onClick={() => {
                setRange(option.value);
                setSelectedWeek(null);
              }}
            >
              {RANGE_LABELS[option.value]}
            </button>
          ))}
        </div>
        <div
          className={`cardio-trend-chart cardio-minutes-chart${weeks.length > 16 ? ' dense' : ''}`}
          role="group"
          aria-label="Minutes per week"
        >
          {weeks.map((item, index) => (
            <button
              type="button"
              key={item.start}
              className="cardio-trend-week"
              aria-label={`Week of ${shortDay(item.start)}: ${item.minutes} min`}
              aria-pressed={index === shownIndex}
              onClick={() => setSelectedWeek(item.start)}
            >
              <span className="cardio-trend-bar-track">
                <i
                  className={item.minutes ? '' : 'unlogged'}
                  style={{ height: `${Math.max(3, (item.minutes / most) * 100)}%` }}
                />
              </span>
              <span className="cardio-trend-week-label">
                {(weeks.length - 1 - index) % labelEvery === 0 ? shortDay(item.start) : ''}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className="stat-grid cardio-records" aria-label="Records">
        {records.map((record) => (
          <div key={record.key}>
            <span>{record.label}</span>
            <b className="num">
              {record.value === null
                ? '–'
                : `${record.value.toLocaleString(undefined, { maximumFractionDigits: 1 })}${record.unit ? ` ${record.unit}` : ''}`}
            </b>
            <small>
              {record.date
                ? `${record.key === 'sessions' ? 'Since ' : ''}${shortDay(record.date)}`
                : 'Not logged'}
            </small>
          </div>
        ))}
      </section>
      <section className="pulse-card cardio-history" ref={historyRef}>
        <div className="cardio-history-header">
          <h2>History</h2>
        </div>
        {filteredSessions.length === 0 && (
          <p className="cardio-history-empty">No sessions logged yet.</p>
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
              // Like a workout still syncing, it can change once the server has it.
              const onDevice = isDeviceCardio(session);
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
                      <strong>{prettyDate(session.session_date)}</strong>
                      <small>{cardioSessionContextLabel(session)}</small>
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
                      onClick={() => shareSession(session)}
                    >
                      Share card
                    </button>
                    {!onDevice && (
                      <>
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
                              exercise_id: cardioExerciseFor(
                                session.activity_type,
                                cardioExercises,
                              ),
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
                      </>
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
    </div>
  );
}

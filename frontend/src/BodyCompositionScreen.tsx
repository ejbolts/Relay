import { BodyWeightTip } from './FeatureDiscoveryTips';
import { BodyHistoryRowMenu } from './BodyHistoryRowMenu';
import { BodySizesCard } from './BodySizesCard';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from './api';
import { invalidateRevisionCache } from './revisionReadCache';
import { BODY_GOALS_KEY, readBodyWeightGoals, shownBodyWeightGoals } from './bodyScreenData';
import { useWeightUnit } from './trainingPreferencesContext';
import { WeightInput } from './WeightInput';
import { formatWeight, weightDecimals, weightFromKg } from './weightUnits';
import type { BodyMeasurement, BodyWeightGoal } from './types';
import { clipBodyWeightGoalPath, trailingWeekAveragesKg } from './bodyTrend';
import {
  FRESH_START_MARKER_LABEL,
  freshStartMarker,
  freshStartOpeningDate,
} from './freshStartView';
import { useLatestFreshStart } from './trainingBlocksContext';
import { checkInEditPayload } from './bodyCheckInForm';
import { bodyGoalPayload, bodyGoalProgressPercent } from './bodyGoalForm';
import { chartWindowHas, chartWindowRange, type ChartWindow } from './chartViewport';
import type { BodyTrendRange } from './bodyTrend';
import {
  bodyGoalKind,
  bodyGoalName,
  bodyGoalTarget,
  maintenanceRange,
  maintenanceStatus,
  weightGoalReached,
  bodyHistoryWithWeightChanges,
  summarizeBodyHistory,
} from './bodyMeasurementHistory';
import type { BodyGoalKind, BodyHistoryPeriod } from './bodyMeasurementHistory';
import { BodyHistoryGoalDivider, BodyHistoryWeightChange } from './BodyHistoryWeightChange';
import { useGoalRemoval } from './useGoalRemoval';
import { Toast, useToast } from './Toast';
import { bodyHistoryPeriodLabel } from './bodyTrend';
import { DEFAULT_BODY_TREND_PREFERENCE, type BodyTrendPreference } from './bodyTrendPreference';
import { PopupDialog } from './PopupDialog';
import { useSlidingIndicator } from './motionHooks';
import { SwipeToDeleteSetRow } from './SwipeToDeleteSetRow';
import { PaginationControls } from './PaginationControls';
import { Icon } from './Icon';
import { TrendChart, type GoalPath, type TrendPoint } from './PulseCharts';
import { PageHeader } from './TodayScreen';
import { dayMonth } from './trainingSummary';
import { localDate } from './utils';
import { dateRangeForDates, TIME_RANGE_OPTIONS } from './dateRanges';
import { HISTORY_PAGE_SIZE, RANGE_LABELS, prettyDate } from './appShared';
import { HOME_READS_SHOWN, missingRead, SCREEN_READS } from './homePendingReads';
import { HomeReadProblem, type HomeReadsView } from './HomeReadProblem';
import { LandscapeChartFrame } from './LandscapeChartFrame';
import { crossesNewYear } from './chartYears';
import { WeighInDialog } from './WeighInDialog';
import type { BodyCheckInPayload } from './bodyCheckInUndo';
import { useWeighInQuestion } from './useWeighInQuestion';
import { useUserSession } from './userContext';
import { goalReachedMessage } from './weighInCheck';
import './bodyScreen.css';

export function BodyCompositionScreen({
  dataRevision = null,
  measurements,
  homeReads,
  onSave,
  onDelete,
  onDataChange,
  entryRequest = 0,
  goalRequest = 0,
  trendPreference = DEFAULT_BODY_TREND_PREFERENCE,
  onOpenSettings,
  accountActions,
}: {
  dataRevision?: string | null;
  measurements: BodyMeasurement[];
  /** Where the check-ins stand, so ones that are missing are never "0 check-ins". */
  homeReads?: HomeReadsView;
  onSave: (payload: {
    measurement_date: string;
    weight_kg: number;
    body_fat_pct: number | null;
    notes: string | null;
  }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onDataChange: () => Promise<void>;
  entryRequest?: number;
  /** Counts requests from elsewhere to open the goal form on Maintain. */
  goalRequest?: number;
  trendPreference?: BodyTrendPreference;
  onOpenSettings?: () => void;
  accountActions?: ReactNode;
}) {
  const weightUnit = useWeightUnit();
  const checkInsMissing = missingRead(homeReads?.reads ?? HOME_READS_SHOWN, 'checkIns');
  // Read ahead at opening (or saved on this device), so the goal shows on Body's first frame.
  const initialGoals = shownBodyWeightGoals(dataRevision);
  const [goalsReady, setGoalsReady] = useState(initialGoals !== undefined);
  const [entryOpen, setEntryOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  // The goal the dialog edits; null while it adds a new goal.
  const [editingGoal, setEditingGoal] = useState<BodyWeightGoal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [goals, setGoals] = useState<BodyWeightGoal[]>(() => initialGoals ?? []);
  const [goalRemovalError, setGoalRemovalError] = useState<string | null>(null);
  const [goalTarget, setGoalTarget] = useState<number | null>(null);
  const [goalMinimum, setGoalMinimum] = useState<number | null>(null);
  const [goalMaximum, setGoalMaximum] = useState<number | null>(null);
  const [goalKind, setGoalKind] = useState<BodyGoalKind>('loss');
  const [goalDate, setGoalDate] = useState('');
  const [savingGoal, setSavingGoal] = useState(false);
  const [editingMeasurement, setEditingMeasurement] = useState<BodyMeasurement | null>(null);
  const [editWeight, setEditWeight] = useState<number | null>(null);
  const [editBodyFat, setEditBodyFat] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const editWeightField = useRef<HTMLInputElement>(null);
  const weighInQuestion = useWeighInQuestion(measurements);
  const { show: showToast } = useToast();
  const { user } = useUserSession();
  const [checkInPage, setCheckInPage] = useState(1);
  const historyPanelRef = useRef<HTMLElement>(null);
  const [historyView, setHistoryView] = useState<'daily' | BodyHistoryPeriod>('daily');
  const historyViewIndicatorRef = useSlidingIndicator<HTMLDivElement>(historyView);
  const trendStatistic = trendPreference.statistic;
  const goalRemoval = useGoalRemoval<BodyWeightGoal>({
    remove: (id) =>
      api.deleteBodyWeightGoal(id).then(() => {
        invalidateRevisionCache(BODY_GOALS_KEY);
      }),
    onRemoved: () => void onDataChange(),
    onRestore: ({ goal, index }) =>
      setGoals((current) =>
        current.some((item) => item.id === goal.id)
          ? current
          : [...current.slice(0, index), goal, ...current.slice(index)],
      ),
    onFailed: setGoalRemovalError,
  });
  const pendingGoalId = goalRemoval.pendingId;
  const activeGoal = goals.find((goal) => goal.active) ?? null;
  const dailyHistory = useMemo(
    () =>
      bodyHistoryWithWeightChanges(
        measurements
          .slice()
          .sort((first, second) => second.measurement_date.localeCompare(first.measurement_date)),
        goals,
        (measurement) => measurement.measurement_date,
        user?.sex,
      ),
    [measurements, goals, user?.sex],
  );
  // A week or month is judged by the goal in force on its last day.
  const historySummaries = useMemo(
    () =>
      bodyHistoryWithWeightChanges(
        historyView === 'daily'
          ? []
          : summarizeBodyHistory(measurements, historyView, trendStatistic),
        goals,
        (summary) => summary.end_date,
        user?.sex,
      ),
    [measurements, historyView, trendStatistic, goals, user?.sex],
  );
  // The card above says they are missing, so there is no history to call empty.
  const historyUnknown = checkInsMissing !== null && !measurements.length;
  const historyCount = historyView === 'daily' ? measurements.length : historySummaries.length;
  const checkInPageCount = Math.max(1, Math.ceil(historyCount / HISTORY_PAGE_SIZE));
  // Clamped here as well as stored, so a shorter history never renders an empty page first.
  const currentCheckInPage = Math.min(checkInPage, checkInPageCount);
  const pagedMeasurements = dailyHistory.slice(
    (currentCheckInPage - 1) * HISTORY_PAGE_SIZE,
    currentCheckInPage * HISTORY_PAGE_SIZE,
  );
  const pagedSummaries = historySummaries.slice(
    (currentCheckInPage - 1) * HISTORY_PAGE_SIZE,
    currentCheckInPage * HISTORY_PAGE_SIZE,
  );
  const latest = measurements[0];
  // The newest reading, which may come from an earlier check-in than the latest weigh-in.
  const latestBodyFat = measurements.find((item) => item.body_fat_pct !== null);

  useEffect(() => {
    setCheckInPage((page) => Math.min(page, checkInPageCount));
  }, [checkInPageCount]);

  // Reaching a loss or gain goal is the moment a maintenance range becomes the next step.
  const goalReached = weightGoalReached(activeGoal, latest?.weight_kg);
  const openMaintenanceGoal = useCallback(() => {
    setError(null);
    setEditingGoal(null);
    setGoalKind('maintain');
    setGoalMinimum(null);
    setGoalMaximum(null);
    setGoalOpen(true);
    setEntryOpen(false);
  }, []);
  useEffect(() => {
    if (goalRequest > 0) openMaintenanceGoal();
  }, [goalRequest, openMaintenanceGoal]);

  useEffect(() => {
    if (entryRequest === 0) return;
    setEntryOpen(true);
    setGoalOpen(false);
  }, [entryRequest]);

  useEffect(() => {
    let cancelled = false;
    let networkAnswered = false;
    // A copy from an earlier revision stays on screen while this revision's read checks it.
    const latest = shownBodyWeightGoals(dataRevision);
    if (latest !== undefined) {
      setGoals(latest.filter((goal) => goal.id !== pendingGoalId()));
      setGoalsReady(true);
    } else {
      setGoalsReady(false);
      void api.saved
        ?.bodyWeightGoals?.()
        .then((saved) => {
          if (!cancelled && !networkAnswered && saved) {
            setGoals(saved.filter((goal) => goal.id !== pendingGoalId()));
          }
        })
        .catch(() => undefined);
    }
    void readBodyWeightGoals(dataRevision)
      .then((next) => {
        // A goal waiting out its Undo window stays hidden when the list reloads.
        networkAnswered = true;
        if (!cancelled) {
          setGoals(next.filter((goal) => goal.id !== pendingGoalId()));
          setGoalsReady(true);
        }
      })
      .catch((reason) => {
        if (!cancelled)
          setError(reason instanceof Error ? reason.message : 'Could not load body-weight goals.');
      });
    return () => {
      cancelled = true;
    };
  }, [dataRevision, pendingGoalId]);

  /** A goal divider in body history; swipe it left to remove the goal, with Undo. */
  function renderGoalDivider(goal: BodyWeightGoal) {
    return (
      <SwipeToDeleteSetRow
        className="body-goal-swipe"
        label={`goal: ${bodyGoalName(goal, weightUnit)}`}
        onDelete={() => removeGoal(goal)}
      >
        <BodyHistoryGoalDivider goal={goal} unit={weightUnit} />
      </SwipeToDeleteSetRow>
    );
  }

  /** Removes a goal at once, with Undo in a popup until the delete is sent. */
  function removeGoal(goal: BodyWeightGoal) {
    const index = goals.findIndex((item) => item.id === goal.id);
    if (index < 0) return;
    setGoalRemovalError(null);
    setGoals((current) => current.filter((item) => item.id !== goal.id));
    goalRemoval.start(goal, index);
  }

  function chooseGoalKind(kind: BodyGoalKind) {
    setGoalKind(kind);
  }

  /** Opens the goal dialog empty, to add a goal that replaces the active one. */
  function openNewGoal() {
    setError(null);
    if (editingGoal) {
      setEditingGoal(null);
      setGoalTarget(null);
      setGoalDate('');
    }
    setGoalKind(activeGoal ? bodyGoalKind(activeGoal) : 'loss');
    setGoalMinimum(activeGoal?.maintenance_min_kg ?? null);
    setGoalMaximum(activeGoal?.maintenance_max_kg ?? null);
    setGoalOpen(true);
    setEntryOpen(false);
  }

  /** Opens the goal dialog filled in with a goal, to change its target or date. */
  function openGoalEdit(goal: BodyWeightGoal) {
    setError(null);
    setEditingGoal(goal);
    setGoalKind(bodyGoalKind(goal));
    setGoalTarget(goal.target_weight_kg);
    setGoalMinimum(goal.maintenance_min_kg ?? null);
    setGoalMaximum(goal.maintenance_max_kg ?? null);
    setGoalDate(goal.target_date);
    setGoalOpen(true);
    setEntryOpen(false);
  }

  function closeGoal() {
    setGoalOpen(false);
    if (editingGoal) {
      // The next new goal starts empty, not with the edited goal's values.
      setEditingGoal(null);
      setGoalTarget(null);
      setGoalDate('');
    }
  }

  async function saveGoal() {
    // An edited goal keeps where it started; a new one starts from the latest weigh-in.
    const checked = bodyGoalPayload({
      kind: goalKind,
      target: goalTarget,
      minimum: goalMinimum,
      maximum: goalMaximum,
      targetDate: goalDate,
      latestKg: latest?.weight_kg ?? null,
      editing: editingGoal,
      today: localDate(),
      unit: weightUnit,
    });
    if (checked.error !== null) {
      setError(checked.error);
      return;
    }
    setSavingGoal(true);
    setError(null);
    try {
      const payload = checked.payload;
      if (editingGoal) {
        const goal = await api.updateBodyWeightGoal(editingGoal.id, payload);
        setGoals((current) => current.map((item) => (item.id === goal.id ? goal : item)));
      } else {
        const goal = await api.createBodyWeightGoal(payload);
        setGoals((current) => [goal, ...current.map((item) => ({ ...item, active: false }))]);
      }
      invalidateRevisionCache(BODY_GOALS_KEY);
      await onDataChange();
      setEditingGoal(null);
      setGoalTarget(null);
      setGoalMinimum(null);
      setGoalMaximum(null);
      setGoalDate('');
      setGoalOpen(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save this target.');
    } finally {
      setSavingGoal(false);
    }
  }

  function beginMeasurementEdit(measurement: BodyMeasurement) {
    setEditingMeasurement(measurement);
    setEditWeight(measurement.weight_kg);
    setEditBodyFat(measurement.body_fat_pct === null ? '' : String(measurement.body_fat_pct));
    setEditError(null);
  }

  /** Saves a check-in, new or edited, and says so when it is the one that reaches the goal. */
  async function saveCheckIn(payload: BodyCheckInPayload) {
    const goalReached = goalReachedMessage(goals, payload, measurements, user?.sex, weightUnit);
    await onSave(payload);
    if (goalReached) showToast({ message: goalReached, duration: 'important' });
  }

  function submitMeasurementEdit() {
    if (!editingMeasurement) return;
    const checked = checkInEditPayload(editingMeasurement, editWeight, editBodyFat, weightUnit);
    setEditError(checked.error);
    if (checked.error !== null) return;
    const { payload } = checked;
    weighInQuestion.askThenSave(payload, editWeightField, () => void saveMeasurementEdit(payload));
  }

  async function saveMeasurementEdit(payload: BodyCheckInPayload) {
    setEditSaving(true);
    try {
      await saveCheckIn(payload);
      setEditingMeasurement(null);
    } catch (saveError) {
      setEditError(
        saveError instanceof Error ? saveError.message : 'Could not update this check-in.',
      );
    } finally {
      setEditSaving(false);
    }
  }

  return (
    <section className="body-screen content-page">
      <PageHeader
        eyebrow={
          checkInsMissing
            ? 'Your check-ins'
            : `${measurements.length} ${measurements.length === 1 ? 'check-in' : 'check-ins'}${latest ? ` · latest ${dayMonth(latest.measurement_date)}` : ''}`
        }
        title="Body"
        onOpenSettings={onOpenSettings}
        accountActions={accountActions}
      />
      <BodyWeightTip
        goalReached={goalReached}
        goals={goals}
        ready={goalsReady}
        onSetGoal={openMaintenanceGoal}
      />
      <div className="body-reference-stats" aria-label="Bodyweight summary">
        <div>
          <span>Bodyweight</span>
          <strong>{latest ? formatWeight(latest.weight_kg, weightUnit) : '–'}</strong>
        </div>
        {activeGoal ? (
          <div className="body-goal-tile">
            <button type="button" onClick={() => openGoalEdit(activeGoal)}>
              <span>
                {`${new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(`${activeGoal.target_date}T12:00:00`))} goal`}
                <Icon name="chevron-right" />
              </span>
              <strong>{bodyGoalTarget(activeGoal, weightUnit)}</strong>
            </button>
            {latest && maintenanceRange(activeGoal) && (
              <small>{maintenanceStatus(activeGoal, latest.weight_kg)}</small>
            )}
          </div>
        ) : (
          <div>
            <span>Weight goal</span>
            <strong>–</strong>
          </div>
        )}
        <div>
          <span>Body fat</span>
          <strong>{latestBodyFat ? `${latestBodyFat.body_fat_pct}%` : '–'}</strong>
          {latestBodyFat && latestBodyFat !== latest && (
            <small>
              <time dateTime={latestBodyFat.measurement_date}>
                {dayMonth(latestBodyFat.measurement_date)}
              </time>
            </small>
          )}
        </div>
      </div>

      <div className="body-reference-actions">
        <button
          className={entryOpen ? 'active' : ''}
          type="button"
          onClick={() => {
            setEntryOpen(true);
            setGoalOpen(false);
          }}
        >
          Log weigh-in
        </button>
        <button
          className={goalOpen && !editingGoal ? 'active' : ''}
          type="button"
          onClick={openNewGoal}
        >
          {activeGoal || !goalsReady ? 'New goal' : 'Set a goal'}
        </button>
      </div>

      {homeReads && <HomeReadProblem view={homeReads} names={SCREEN_READS.body} loadingLine />}
      {measurements.length > 1 && (
        <section className="pulse-card body-trend-panel">
          <header className="pulse-card-header">
            <h2>Trend</h2>
          </header>
          <BodyTrendChart measurements={measurements} goals={goals} />
        </section>
      )}

      <BodySizesCard dataRevision={dataRevision} />

      {goalOpen && (
        <PopupDialog
          title={editingGoal ? 'Edit goal' : 'Add bodyweight goal'}
          className="body-goal-popup"
          busy={savingGoal}
          onClose={closeGoal}
          actions={
            <>
              {editingGoal && (
                <button
                  type="button"
                  className="popup-tertiary-action is-danger body-goal-remove"
                  disabled={savingGoal}
                  onClick={() => {
                    const goal = editingGoal;
                    closeGoal();
                    removeGoal(goal);
                  }}
                >
                  Remove goal
                </button>
              )}
              <button type="button" disabled={savingGoal} onClick={closeGoal}>
                Cancel
              </button>
              <button
                type="submit"
                form="body-goal-form"
                className="popup-primary-action"
                disabled={savingGoal}
              >
                {savingGoal ? 'Saving…' : editingGoal ? 'Save goal' : 'Set goal'}
              </button>
            </>
          }
        >
          <form
            id="body-goal-form"
            className="body-goal-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveGoal();
            }}
          >
            {activeGoal && latest && bodyGoalKind(activeGoal) === 'maintain' && (
              <div className="body-goal-progress">
                <div>
                  <strong>{formatWeight(latest.weight_kg, weightUnit)}</strong>
                  <span>
                    Maintaining {bodyGoalTarget(activeGoal, weightUnit)} until{' '}
                    {prettyDate(activeGoal.target_date)}
                  </span>
                </div>
              </div>
            )}
            {activeGoal && latest && bodyGoalKind(activeGoal) !== 'maintain' && (
              <div className="body-goal-progress">
                <div>
                  <strong>{formatWeight(latest.weight_kg, weightUnit)}</strong>
                  <span>
                    → {formatWeight(activeGoal.target_weight_kg, weightUnit)} by{' '}
                    {prettyDate(activeGoal.target_date)}
                  </span>
                </div>
                <div className="zone2-track">
                  <i
                    style={{
                      width: `${bodyGoalProgressPercent(activeGoal, latest.weight_kg)}%`,
                    }}
                  />
                </div>
              </div>
            )}
            {/* An edit changes the target and date; a new direction is a new goal. */}
            {!editingGoal && (
              <div className="segmented-control body-goal-kind" role="radiogroup" aria-label="Goal">
                {(
                  [
                    ['loss', 'Lose'],
                    ['gain', 'Gain'],
                    ['maintain', 'Maintain'],
                  ] as const
                ).map(([kind, label]) => (
                  <button
                    key={kind}
                    type="button"
                    role="radio"
                    aria-checked={goalKind === kind}
                    className={goalKind === kind ? 'active' : ''}
                    onClick={() => chooseGoalKind(kind)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className="goal-entry-fields">
              {goalKind === 'maintain' ? (
                <>
                  <label>
                    Minimum ({weightUnit})
                    <WeightInput weightKg={goalMinimum} onWeightChange={setGoalMinimum} />
                  </label>
                  <label>
                    Maximum ({weightUnit})
                    <WeightInput weightKg={goalMaximum} onWeightChange={setGoalMaximum} />
                  </label>
                </>
              ) : (
                <label>
                  Target ({weightUnit})
                  <WeightInput weightKg={goalTarget} onWeightChange={setGoalTarget} />
                </label>
              )}
              <label>
                {goalKind === 'maintain' ? 'Until' : 'Target date'}
                <input
                  type="date"
                  value={goalDate}
                  onChange={(event) => setGoalDate(event.target.value)}
                />
              </label>
            </div>
            {error && <p className="inline-error">{error}</p>}
          </form>
        </PopupDialog>
      )}

      {entryOpen && (
        <WeighInDialog
          measurements={measurements}
          onSave={saveCheckIn}
          onClose={() => setEntryOpen(false)}
        />
      )}
      {weighInQuestion.dialog}

      <div
        ref={historyViewIndicatorRef}
        className="body-log-tabs slide-indicator"
        role="tablist"
        aria-label="Bodyweight records"
        hidden={historyUnknown}
      >
        {(
          [
            ['daily', 'Daily'],
            ['week', bodyHistoryPeriodLabel('week', trendStatistic)],
            ['month', bodyHistoryPeriodLabel('month', trendStatistic)],
          ] as const
        ).map(([view, label]) => (
          <button
            key={view}
            className={historyView === view ? 'active' : ''}
            type="button"
            role="tab"
            aria-selected={historyView === view}
            onClick={() => {
              setHistoryView(view);
              setCheckInPage(1);
              setEditingMeasurement(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <section
        className="panel body-history-panel"
        role="tabpanel"
        ref={historyPanelRef}
        hidden={historyUnknown}
      >
        <div className="panel-heading">
          <div>
            <p className="section-kicker">HISTORY</p>
            <h2>Check-ins</h2>
          </div>
        </div>
        {!historyCount && !historyUnknown && (
          <p className="body-empty">Your first check-in will appear here.</p>
        )}
        {historyCount > 0 && (
          <div
            className={`body-history-table-head${historyView === 'daily' ? '' : ' body-history-summary-grid'}`}
            aria-hidden="true"
          >
            <span>
              {historyView === 'daily' ? 'Date' : historyView === 'week' ? 'Week' : 'Month'}
            </span>
            <span>Bodyweight</span>
            <span>Body fat</span>
            {historyView === 'daily' && <span />}
          </div>
        )}
        {goalRemovalError && (
          <p className="inline-error" role="alert">
            {goalRemovalError}
          </p>
        )}
        {historyView === 'daily' &&
          pagedMeasurements.map((measurement) => (
            <Fragment key={measurement.id}>
              <article>
                <div className="body-history-date">
                  <strong>
                    {new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(
                      new Date(`${measurement.measurement_date}T12:00:00`),
                    )}
                  </strong>
                  <HistoryYear from={measurement.measurement_date} />
                </div>
                <div className="body-history-weight">
                  <strong>
                    {formatWeight(measurement.weight_kg, weightUnit)}
                    <BodyHistoryWeightChange
                      change={measurement.weight_change}
                      comparison="previous check-in"
                      unit={weightUnit}
                      decimals={weightDecimals(weightUnit)}
                    />
                  </strong>
                  {measurement.is_sample && <small>Sample</small>}
                  {measurement.notes && <p>{measurement.notes}</p>}
                </div>
                <div
                  className={`body-history-fat${measurement.body_fat_pct === null ? ' none' : ''}`}
                >
                  <strong>
                    <BodyFatValue
                      value={
                        measurement.body_fat_pct === null ? null : `${measurement.body_fat_pct}%`
                      }
                    />
                  </strong>
                </div>
                <BodyHistoryRowMenu
                  label={`Actions for ${prettyDate(measurement.measurement_date)}`}
                  onEdit={() => beginMeasurementEdit(measurement)}
                  onDelete={() => onDelete(measurement.id)}
                />
              </article>
              {editingMeasurement?.id === measurement.id && (
                <form
                  className="body-edit-form"
                  aria-label={`Edit check-in for ${prettyDate(editingMeasurement.measurement_date)}`}
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitMeasurementEdit();
                  }}
                >
                  <header>
                    <div>
                      <p className="section-kicker">EDIT CHECK-IN</p>
                      <h2>{prettyDate(editingMeasurement.measurement_date)}</h2>
                    </div>
                  </header>
                  <div className="body-edit-content">
                    <div className="body-edit-fields">
                      <label>
                        Weight ({weightUnit})
                        <WeightInput
                          ref={editWeightField}
                          weightKg={editWeight}
                          onWeightChange={setEditWeight}
                        />
                      </label>
                      <label>
                        Body fat %
                        <input
                          inputMode="decimal"
                          type="number"
                          min="1"
                          max="70"
                          step="0.1"
                          value={editBodyFat}
                          onChange={(event) => setEditBodyFat(event.target.value)}
                          placeholder="Optional"
                        />
                      </label>
                    </div>
                    {editError && <p className="inline-error">{editError}</p>}
                  </div>
                  <div className="body-edit-actions">
                    <button
                      type="button"
                      disabled={editSaving}
                      onClick={() => setEditingMeasurement(null)}
                    >
                      Cancel
                    </button>
                    <button type="submit" disabled={editSaving}>
                      {editSaving ? 'Saving…' : 'Save changes'}
                    </button>
                  </div>
                </form>
              )}
              {measurement.goal_change && renderGoalDivider(measurement.goal_change)}
            </Fragment>
          ))}
        {historyView !== 'daily' &&
          pagedSummaries.map((summary) => (
            <Fragment key={summary.start_date}>
              <article className="body-history-summary-grid">
                <div className="body-history-date">
                  <strong>
                    {historyView === 'week'
                      ? `${new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(new Date(`${summary.start_date}T12:00:00`))} – ${new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(new Date(`${summary.end_date}T12:00:00`))}`
                      : new Intl.DateTimeFormat(undefined, { month: 'long' }).format(
                          new Date(`${summary.start_date}T12:00:00`),
                        )}
                  </strong>
                  <HistoryYear from={summary.start_date} to={summary.end_date} />
                </div>
                <div className="body-history-weight">
                  <strong>
                    {weightFromKg(summary.weight_kg, weightUnit).toFixed(1)} {weightUnit}
                    <BodyHistoryWeightChange
                      change={summary.weight_change}
                      comparison={`previous ${historyView === 'week' ? 'week' : 'month'} with check-ins`}
                      unit={weightUnit}
                      decimals={1}
                      fixed
                    />
                  </strong>
                  <small>
                    {summary.count} {summary.count === 1 ? 'check-in' : 'check-ins'}
                  </small>
                </div>
                <div className={`body-history-fat${summary.body_fat_pct === null ? ' none' : ''}`}>
                  <strong>
                    <BodyFatValue
                      value={
                        summary.body_fat_pct === null ? null : `${summary.body_fat_pct.toFixed(1)}%`
                      }
                    />
                  </strong>
                </div>
              </article>
              {summary.goal_change && renderGoalDivider(summary.goal_change)}
            </Fragment>
          ))}
        {(historyView === 'daily' ? pagedMeasurements : pagedSummaries).some(
          (row) => row.body_fat_pct !== null,
        ) && <p className="body-history-note">Body fat is an estimate.</p>}
        <PaginationControls
          currentPage={currentCheckInPage}
          totalPages={checkInPageCount}
          onPageChange={setCheckInPage}
          label={`${historyView} bodyweight history`}
          scrollTarget={historyPanelRef}
        />
      </section>
      {goalRemoval.pending && (
        <Toast
          id={goalRemoval.pending.goal.id}
          message="Goal removed"
          duration="important"
          action={{ label: 'Undo', run: goalRemoval.undo }}
          dismissLabel="Dismiss goal notification"
          onDismiss={goalRemoval.dismiss}
        />
      )}
    </section>
  );
}

/** A row's body fat with its name, which the column heading shows but a screen reader doesn't get. */
function BodyFatValue({ value }: { value: string | null }) {
  return value === null ? (
    <>
      <span aria-hidden="true">–</span>
      <span className="sr-only">No body fat</span>
    </>
  ) : (
    <>
      {value}
      <span className="body-history-fat-name"> body fat</span>
    </>
  );
}

/** A history row's year, left out for this year's rows. */
function HistoryYear({ from, to = from }: { from: string; to?: string }) {
  const [first, last] = [from.slice(0, 4), to.slice(0, 4)];
  const thisYear = String(new Date().getFullYear());
  if (first === thisYear && last === thisYear) return null;
  return <small>{first === last ? first : `${first}–${last}`}</small>;
}

function BodyTrendChart({
  measurements,
  goals,
}: {
  measurements: BodyMeasurement[];
  goals: BodyWeightGoal[];
}) {
  const weightUnit = useWeightUnit();
  const [displayRange, setDisplayRange] = useState<BodyTrendRange>('3m');
  const [openingView, setOpeningView] = useState(true);
  const freshStart = useLatestFreshStart('body');
  // Weight and body fat use different units, so they are separate views rather than two y-axes.
  const [series, setSeries] = useState<'weight' | 'fat'>('weight');
  const measurementDates = useMemo(
    () => measurements.map((item) => item.measurement_date),
    [measurements],
  );
  const chooseRange = useCallback((next: BodyTrendRange) => {
    setOpeningView(false);
    setDisplayRange(next);
  }, []);
  // A pinched or panned chart, kept for the measure it was zoomed on.
  const [savedZoom, setSavedZoom] = useState<{ series: string; zoom: ChartWindow } | null>(null);
  const chartZoom = savedZoom?.series === series ? savedZoom.zoom : null;
  const selectRange = (next: BodyTrendRange) => {
    setSavedZoom(null);
    chooseRange(next);
  };
  const changeChartZoom = useCallback(
    (next: ChartWindow | null) => {
      setSavedZoom(next ? { series, zoom: next } : null);
      // The range chips follow a pinch to the nearest range.
      if (next) chooseRange(chartWindowRange(next, measurementDates));
    },
    [series, chooseRange, measurementDates],
  );
  // Until a range is chosen, the chart opens at the latest fresh start when that is more recent.
  const rangeStart = dateRangeForDates(measurementDates, displayRange).start_date;
  const shownFrom = openingView ? freshStartOpeningDate(rangeStart, freshStart) : rangeStart;
  // Whether a reading is in view: from the range's start, or inside a zoomed chart.
  const inView = (date: string) =>
    chartZoom ? chartWindowHas(chartZoom, date) : !shownFrom || date >= shownFrom;
  const hasBodyFat = measurements.some((item) => item.body_fat_pct !== null);
  // The chart holds every reading, so a pinch can reach earlier ones; it marks a fresh start
  // whenever its view reaches it.
  const freshStartLine = freshStartMarker(freshStart, undefined);
  const marker = useMemo(
    () => (freshStartLine ? { date: freshStartLine, label: FRESH_START_MARKER_LABEL } : null),
    [freshStartLine],
  );
  const activeGoal = goals.find((goal) => goal.active) ?? null;
  const fullGoal = activeGoal ? clipBodyWeightGoalPath(activeGoal) : null;
  const oldestFirst = useMemo(() => measurements.slice().reverse(), [measurements]);
  const averagePoints = useMemo<TrendPoint[]>(() => {
    const averages = trailingWeekAveragesKg(
      measurements,
      oldestFirst.map((item) => item.measurement_date),
    );
    return oldestFirst.map((item, index) => ({
      date: item.measurement_date,
      value: weightFromKg(averages[index], weightUnit),
      detail: `weighed ${formatWeight(item.weight_kg, weightUnit)}`,
    }));
  }, [measurements, oldestFirst, weightUnit]);
  const dailyPoints = useMemo<TrendPoint[]>(
    () =>
      oldestFirst.map((item) => ({
        date: item.measurement_date,
        value: weightFromKg(item.weight_kg, weightUnit),
      })),
    [oldestFirst, weightUnit],
  );
  const fatPoints = useMemo<TrendPoint[]>(
    () =>
      oldestFirst
        .filter((item) => item.body_fat_pct !== null)
        .map((item) => ({ date: item.measurement_date, value: item.body_fat_pct! })),
    [oldestFirst],
  );
  const goalPath = useMemo<GoalPath | null>(
    () =>
      fullGoal && series === 'weight'
        ? {
            startDate: fullGoal.start_date,
            startValue: weightFromKg(fullGoal.start_weight_kg, weightUnit),
            endDate: fullGoal.target_date,
            endValue: weightFromKg(fullGoal.target_weight_kg, weightUnit),
            ...(maintenanceRange(activeGoal!)
              ? {
                  minValue: weightFromKg(activeGoal!.maintenance_min_kg!, weightUnit),
                  maxValue: weightFromKg(activeGoal!.maintenance_max_kg!, weightUnit),
                }
              : {}),
            label: `Goal ${bodyGoalTarget(activeGoal!, weightUnit)}`,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      fullGoal?.start_date,
      fullGoal?.target_date,
      fullGoal?.start_weight_kg,
      fullGoal?.target_weight_kg,
      activeGoal?.maintenance_min_kg,
      activeGoal?.maintenance_max_kg,
      series,
      weightUnit,
    ],
  );
  const showFat = series === 'fat' && hasBodyFat;
  // Year lines are offered once the chart reaches across a 1 January.
  const shownFatPoints = fatPoints.filter((point) => inView(point.date));
  const trendCrossesNewYear = crossesNewYear(
    showFat
      ? shownFatPoints.map((point) => point.date)
      : [
          ...dailyPoints.filter((point) => inView(point.date)).map((point) => point.date),
          ...(goalPath ? [goalPath.startDate, goalPath.endDate].filter(inView) : []),
        ],
  );
  const bodyRangeIndicatorRef = useSlidingIndicator<HTMLDivElement>(displayRange);
  const bodySeriesIndicatorRef = useSlidingIndicator<HTMLDivElement>(showFat);

  return (
    <div className="body-trend-chart">
      <div className="body-trend-chart-controls">
        <div
          ref={bodyRangeIndicatorRef}
          className="range-chips slide-indicator"
          role="tablist"
          aria-label="Body composition range"
        >
          {TIME_RANGE_OPTIONS.map((option) => (
            <button
              type="button"
              role="tab"
              key={option.value}
              aria-selected={displayRange === option.value}
              aria-label={option.label}
              className={displayRange === option.value ? 'active' : ''}
              onClick={() => selectRange(option.value)}
            >
              {RANGE_LABELS[option.value]}
            </button>
          ))}
        </div>
        {hasBodyFat && (
          <div
            ref={bodySeriesIndicatorRef}
            className="segmented-control compact slide-indicator"
            role="tablist"
            aria-label="Body measure"
          >
            <button
              type="button"
              role="tab"
              aria-selected={!showFat}
              className={!showFat ? 'active' : ''}
              onClick={() => setSeries('weight')}
            >
              Weight
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showFat}
              className={showFat ? 'active' : ''}
              onClick={() => setSeries('fat')}
            >
              Body fat
            </button>
          </div>
        )}
      </div>
      <LandscapeChartFrame
        title={showFat ? 'Body fat trend' : 'Bodyweight trend'}
        controls={null}
        yearLines={trendCrossesNewYear}
      >
        {(expanded, _close, showYearLines) =>
          showFat ? (
            <TrendChart
              points={fatPoints}
              label="Body fat percentage"
              seriesLabel="Body fat"
              unit="%"
              height={200}
              fillHeight={expanded}
              viewStart={shownFrom}
              zoom={chartZoom}
              onZoomChange={changeChartZoom}
              yearLines={showYearLines}
              marker={marker}
            />
          ) : (
            <TrendChart
              points={averagePoints}
              backgroundPoints={dailyPoints}
              label="Bodyweight, 7-day average over daily weigh-ins"
              seriesLabel="7-day average"
              unit={weightUnit}
              area={false}
              goalPath={goalPath}
              height={200}
              fillHeight={expanded}
              viewStart={shownFrom}
              zoom={chartZoom}
              onZoomChange={changeChartZoom}
              yearLines={showYearLines}
              marker={marker}
            />
          )
        }
      </LandscapeChartFrame>
      <ul className="chart-legend" aria-label="Chart legend">
        {showFat ? (
          <li>
            <i className="legend-line" aria-hidden="true" />
            Body fat · {shownFatPoints.length}{' '}
            {shownFatPoints.length === 1 ? 'reading' : 'readings'}
          </li>
        ) : (
          <>
            <li>
              <i className="legend-dot" aria-hidden="true" />
              Daily weigh-in
            </li>
            <li>
              <i className="legend-line" aria-hidden="true" />
              7-day average
            </li>
            {goalPath && (
              <li>
                <i className="legend-goal" aria-hidden="true" />
                Goal
              </li>
            )}
          </>
        )}
      </ul>
    </div>
  );
}

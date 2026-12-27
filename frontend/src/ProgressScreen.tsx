import { MachineWeightTip } from './FeatureDiscoveryTips';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { captureAccountCacheScope } from './accountCacheScope';
import { isCardioActivityRow, libraryRowSummaries, type CardioLibrary } from './cardioLibrary';
import type { ExerciseAddAction } from './ExerciseAddMenu';
import { api } from './api';
import { canPrefetch } from './webPrefetch';
import { MachineWeightsDialog } from './lazyScreens';
import { type MachineView } from './machineWeights';
import { useWeightUnit } from './trainingPreferencesContext';
import { formatWeight, weightFromKg } from './weightUnits';
import type {
  BodyMeasurement,
  Exercise,
  ExerciseProgress,
  PersonalRecord,
  SharedProfileSummary,
  WeightMapping,
} from './types';
import type { BodyTrendRange } from './bodyTrend';
import { ExerciseIcon } from './ExerciseIcon';
import { ExerciseMuscleHelp } from './ExerciseMuscleHelp';
import {
  invalidateRevisionCache,
  peekRevisionCached,
  readRevisionCached,
} from './revisionReadCache';
import { ExerciseLibraryList } from './ExerciseLibraryList';
import { ExerciseMergeDialog } from './lazyScreens';
import { ExerciseMergeNudge } from './ExerciseMergeNudge';
import { ExerciseOptionsMenu } from './ExerciseOptionsMenu';
import { ExerciseEditDialog } from './lazyScreens';
import { type ExerciseLibraryState } from './useExerciseLibrary';
import { ExerciseSessionSheet } from './ExerciseSessionSheet';
import { ProgressExerciseSearch } from './ProgressExerciseSearch';
import {
  bestSetLabel,
  hasProgressValue,
  lowerIsBetter,
  PROGRESS_METRICS,
  progressPointsForChart,
  weeklyProgressPoints,
  type ProgressMetric,
} from './progressChart';
import { useSlidingIndicator } from './motionHooks';
import { PaginationControls } from './PaginationControls';
import { Icon } from './Icon';
import { machineButtonLabel, machineButtonShown } from './exerciseMachines';
import type { MachineFilter } from './MachineHistoryFilter';
import { SavedMachineSheet } from './MachineSheet';
import { TrendChart, type TrendPoint } from './TrendChart';
import { PageHeader } from './TodayScreen';
import { dayMonth, groupByYear, shortDate } from './trainingSummary';
import { localDate } from './utils';
import { LiftLeaderboardCard } from './lazyScreens';
import { savedExerciseChange, type SavedExerciseChange } from './savedExercise';
import { useToast } from './Toast';
import { useLatestFreshStart, useTrainingBlocks } from './trainingBlocksContext';
import { isAllTimeRecord, recordBadgeLabel } from './recordScope';
import { dateRangeForDates, TIME_RANGE_OPTIONS } from './dateRanges';
import {
  FRESH_START_MARKER_LABEL,
  freshStartMarker,
  freshStartOpeningDate,
} from './freshStartView';
import { exerciseHiddenNotice } from './exerciseEdit';
import {
  activeProgressScope,
  exerciseProgressView,
  exerciseRecordWorkoutIds,
  progressChartRange,
  progressScopeBlock,
  progressScopes,
} from './exerciseProgressScope';
import { chartWindowHas, chartWindowRange, type ChartWindow } from './chartViewport';
import { HISTORY_PAGE_SIZE, RANGE_LABELS, prettyDate } from './appShared';
import { LoadingState } from './LoadingState';
import { LandscapeChartFrame } from './LandscapeChartFrame';
import { crossesNewYear } from './chartYears';
import { EmptyState } from './EmptyState';

/** "zercher squat" as "Zercher Squat", for an exercise named from a search. */

export interface ExerciseDetailHeader {
  exercise: Exercise;
  sessionCount: number | null;
  /** The training block the progress is scoped to, if any. */
  blockName?: string | null;
  onBack: () => void;
  onMerge?: (trigger: HTMLButtonElement) => void;
  onEdit?: (trigger: HTMLButtonElement) => void;
  onToggleHidden?: () => void;
  /** Lifts only: cardio has no saved machines. */
  onMachines?: () => void;
}

/** Shows an exercise's page, or the list; `onScreen` is whether either of them is showing now. */
type ShowExercise = (exerciseId: string | null, onScreen: boolean) => void;
export type ShowExerciseRef = RefObject<ShowExercise | null>;

export function ProgressScreen({
  exerciseLibrary,
  dataRevision = null,
  exercises,
  exercisesProblem,
  personalRecords,
  onOpenWorkout,
  embedded = false,
  initialExerciseId = null,
  openMachineWeights = false,
  onMachineWeightsOpened,
  defaultExerciseId = null,
  browseFirst = false,
  onOpenSettings,
  onDetailChange,
  onDetailOpened,
  onLeaveDetail,
  showDetail,
  onCreateExercise,
  onExercisesMerged,
  onExerciseSaved,
  onRecordsChange,
  onShowMachineHistory,
  onOpenMember,
  cardio = null,
  cardioAddActions,
  renderCardio,
}: {
  exerciseLibrary: ExerciseLibraryState;
  dataRevision?: string | null;
  exercises: Exercise[];
  /** Says that the exercises are missing, while they are. */
  exercisesProblem?: ReactNode;
  measurements: BodyMeasurement[];
  personalRecords: PersonalRecord[];
  onOpenWorkout: (workoutId: string, exerciseId: string) => void;
  /** Opens a friend's profile from the exercise's friends ranking. */
  onOpenMember?: (member: Pick<SharedProfileSummary, 'id' | 'display_name'>) => void;
  embedded?: boolean;
  initialExerciseId?: string | null;
  /** Asked for from elsewhere: Machine weights opens once this exercise's machines have loaded. */
  openMachineWeights?: boolean;
  onMachineWeightsOpened?: () => void;
  defaultExerciseId?: string | null;
  browseFirst?: boolean;
  onOpenSettings?: () => void;
  onDetailChange?: (header: ExerciseDetailHeader | null) => void;
  /** Called when an exercise is opened from the list. */
  onDetailOpened?: (exerciseId: string) => void;
  /** The page's back arrow; without it, the arrow shows the list. */
  onLeaveDetail?: () => void;
  /** Lets Back and Forward open and close an exercise's page. */
  showDetail?: ShowExerciseRef;
  onCreateExercise?: () => void;
  onExercisesMerged?: () => Promise<void>;
  /** Puts an exercise the server saved into the lists on screen, before they are read again. */
  onExerciseSaved?: (change: SavedExerciseChange) => void;
  /** Saving machine weights rebuilds personal records, so they are loaded again. */
  onRecordsChange?: () => Promise<void>;
  /** Cardio rows for the library; each opens the page `renderCardio` draws. */
  cardio?: CardioLibrary | null;
  /** The library's + menu, offering cardio as well as a new exercise. */
  cardioAddActions?: ExerciseAddAction[];
  renderCardio?: (machine: Exercise) => ReactNode;
  /** Lists the sessions done on a saved machine. */
  onShowMachineHistory?: (machine: MachineFilter) => void;
}) {
  const { block, config: blockConfig, select: selectBlock } = useTrainingBlocks();
  const blockId = block?.id;
  const weightUnit = useWeightUnit();
  const [mergeRequest, setMergeRequest] = useState<{ sourceId?: string; targetId?: string } | null>(
    null,
  );
  const { show: showToast, dismiss: dismissToast } = useToast();
  const strengthExercises = useMemo(
    () => exercises.filter((exercise) => exercise.kind === 'strength'),
    [exercises],
  );
  const [exerciseId, setExerciseId] = useState(() => {
    const preferred = [initialExerciseId, defaultExerciseId].find(
      (id) => id && strengthExercises.some((exercise) => exercise.id === id),
    );
    return preferred ?? strengthExercises[0]?.id ?? '';
  });
  const [metric, setMetric] = useState<ProgressMetric>('estimated_1rm');
  // A cardio exercise opens its own page from the library, in place of a lift's progress.
  const isCardioRow = (id: string | null | undefined): id is string =>
    Boolean(
      id && (isCardioActivityRow(id) || exercises.some((e) => e.id === id && e.kind === 'cardio')),
    );
  const [cardioId, setCardioId] = useState<string | null>(() =>
    browseFirst && isCardioRow(initialExerciseId) ? initialExerciseId : null,
  );
  const isExercise = (id: string | null): id is string =>
    strengthExercises.some((exercise) => exercise.id === id) || isCardioRow(id);
  const [fullProgress, setFullProgress] = useState(
    !browseFirst || (isExercise(initialExerciseId) && !isCardioRow(initialExerciseId)),
  );
  // Lift progress loads only while a lift's page is open.
  const libraryMode = browseFirst && !fullProgress;
  const openedId = useRef<string | null>(null);
  const [displayRange, setDisplayRange] = useState<BodyTrendRange>('3m');
  const [openingView, setOpeningView] = useState(true);
  const freshStart = useLatestFreshStart();
  const [loadedProgress, setProgress] = useState<ExerciseProgress | null>(null);
  const progress = loadedProgress?.exercise.id === exerciseId ? loadedProgress : null;
  const [progressError, setProgressError] = useState<string | null>(null);
  const [progressAttempt, setProgressAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sessionPage, setSessionPage] = useState(1);
  const sessionsRef = useRef<HTMLElement>(null);
  const [pickerRequest, setPickerRequest] = useState(0);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [loadedMapping, setMapping] = useState<{
    exerciseId: string;
    mapping: WeightMapping;
  } | null>(null);
  const mapping = loadedMapping?.exerciseId === exerciseId ? loadedMapping.mapping : null;
  const [machineView, setMachineView] = useState<{ exerciseId: string; view: MachineView }>({
    exerciseId,
    view: 'all',
  });
  const [mappingOpen, setMappingOpen] = useState(false);
  const [machinesOpen, setMachinesOpen] = useState(false);
  const [machineChanges, setMachineChanges] = useState(0);
  const openMachines = useCallback(() => setMachinesOpen(true), []);
  const mappingLoaded = mapping !== null && exerciseId === initialExerciseId;
  useEffect(() => {
    if (!openMachineWeights || !mappingLoaded) return;
    setMappingOpen(true);
    onMachineWeightsOpened?.();
  }, [openMachineWeights, mappingLoaded, onMachineWeightsOpened]);
  const libraryRoot = useRef<HTMLDivElement>(null);
  const libraryScroll = useRef(0);
  const metricIndicatorRef = useSlidingIndicator<HTMLDivElement>(metric);
  // The block is a tab beside the time ranges: progress covers either the block or a range.
  const scopeBlock = progressScopeBlock(block, blockConfig.blocks, localDate());
  const activeScope = activeProgressScope(block, displayRange);
  const chartRange = progressChartRange(block, displayRange);
  const rangeIndicatorRef = useSlidingIndicator<HTMLDivElement>(activeScope);
  const selectedExercise = strengthExercises.find((exercise) => exercise.id === exerciseId) ?? null;
  const canMergeSelected = Boolean(selectedExercise?.is_custom && onExercisesMerged);
  const canEditSelected = Boolean(selectedExercise && onExercisesMerged);
  // What the header's functions act on, read when one is used. A function kept between renders
  // keeps the render it was made in. Two that are renewed at different times keep each other's
  // renders in turn, and with them the sessions and workouts loaded then, until a reload. So those
  // of this page are never renewed. The exceptions are `backToExercises` and `changeChartZoom`:
  // whenever the exercise renews the first, it renews the second too.
  const latest = useRef<{
    exerciseId: string;
    lift: Exercise | null;
    cardio: Exercise | null;
    onExercisesMerged: typeof onExercisesMerged;
  }>({ exerciseId, lift: null, cardio: null, onExercisesMerged });
  const openSelectedMerge = useCallback(
    () => setMergeRequest({ sourceId: latest.current.exerciseId }),
    [],
  );
  const openSuggestedMerge = useCallback(
    (targetId: string) => setMergeRequest({ sourceId: latest.current.exerciseId, targetId }),
    [],
  );
  /** Shows a changed or merged exercise at once, before the lists are read again. */
  function showSavedExercise(exercise: Exercise, mergedId?: string) {
    onExerciseSaved?.(savedExerciseChange(exercise, mergedId));
    void onExercisesMerged?.();
  }
  const [editOpen, setEditOpen] = useState(false);
  const openSelectedEdit = useCallback(() => setEditOpen(true), []);
  const setSelectedHidden = useCallback(
    async (exercise: Exercise, hidden: boolean, undoable: boolean) => {
      try {
        await api.updateExercise(exercise.id, { hidden });
        await latest.current.onExercisesMerged?.();
        showToast({
          message: exerciseHiddenNotice(hidden),
          action: undoable
            ? {
                label: 'Undo',
                run: () => {
                  dismissToast();
                  void setSelectedHidden(exercise, !hidden, false);
                },
              }
            : undefined,
        });
      } catch (caught) {
        showToast({
          message: caught instanceof Error ? caught.message : 'The exercise could not be changed.',
          variant: 'error',
        });
      }
    },
    [showToast, dismissToast],
  );
  const toggleSelectedHidden = useCallback(() => {
    const { lift } = latest.current;
    if (lift) void setSelectedHidden(lift, !lift.hidden, true);
  }, [setSelectedHidden]);

  const backToExercises = useCallback(() => {
    setFullProgress(false);
    setCardioId(null);
    const returnTo = openedId.current ?? exerciseId;
    requestAnimationFrame(() => {
      window.scrollTo({ top: libraryScroll.current, behavior: 'instant' });
      const button = [
        ...(libraryRoot.current?.querySelectorAll<HTMLButtonElement>('[data-exercise-id]') ?? []),
      ].find((item) => item.dataset.exerciseId === returnTo);
      button?.focus({ preventScroll: true });
    });
  }, [exerciseId]);
  // After a reload, an exercise's page can be asked for before the exercises have loaded.
  const awaitedId = useRef(
    browseFirst && !isExercise(initialExerciseId) ? initialExerciseId : null,
  );
  function openDetail(id: string, fromList: boolean) {
    awaitedId.current = null;
    if (fromList) libraryScroll.current = window.scrollY;
    openedId.current = id;
    if (isCardioRow(id)) setCardioId(id);
    else {
      setCardioId(null);
      setExerciseId(id);
      setFullProgress(true);
    }
  }
  const openId = cardioId ?? (fullProgress ? exerciseId : null);
  useEffect(() => {
    if (!browseFirst || !showDetail) return;
    showDetail.current = (id, onScreen) => {
      if (id !== null && isExercise(id)) {
        if (id === openId) return;
        openDetail(id, onScreen && openId === null);
        if (onScreen) requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
      } else if (openId !== null) {
        if (onScreen) return backToExercises();
        setFullProgress(false);
        setCardioId(null);
      }
    };
    return () => {
      showDetail.current = null;
    };
  });
  useEffect(() => {
    if (isExercise(awaitedId.current)) openDetail(awaitedId.current, false);
    // Only the exercises can tell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exercises]);
  const cardioRow = cardioId ? (cardio?.rows.find((row) => row.id === cardioId) ?? null) : null;
  const cardioSessionCount = cardioId ? (cardio?.sessions.get(cardioId)?.length ?? 0) : null;
  // Logged activities that are not library exercises cannot be hidden or merged.
  const cardioExercise = cardioRow && !isCardioActivityRow(cardioRow.id) ? cardioRow : null;
  useEffect(() => {
    latest.current = {
      exerciseId,
      lift: selectedExercise,
      cardio: cardioExercise,
      onExercisesMerged,
    };
  });
  const openCardioMerge = useCallback(
    () => setMergeRequest({ sourceId: latest.current.cardio?.id }),
    [],
  );
  const toggleCardioHidden = useCallback(() => {
    const { cardio: exercise } = latest.current;
    if (exercise) void setSelectedHidden(exercise, !exercise.hidden, true);
  }, [setSelectedHidden]);
  const progressSessionCount = progress?.points.length ?? null;
  useEffect(() => {
    onDetailChange?.(
      browseFirst && cardioRow
        ? {
            exercise: cardioRow,
            sessionCount: cardioSessionCount,
            onBack: onLeaveDetail ?? backToExercises,
            onMerge: cardioExercise?.is_custom && onExercisesMerged ? openCardioMerge : undefined,
            onToggleHidden: cardioExercise && onExercisesMerged ? toggleCardioHidden : undefined,
          }
        : browseFirst && fullProgress && selectedExercise
          ? {
              exercise: selectedExercise,
              sessionCount: progressSessionCount,
              blockName: block?.name ?? null,
              onBack: onLeaveDetail ?? backToExercises,
              onMerge: canMergeSelected ? openSelectedMerge : undefined,
              onEdit: canEditSelected && selectedExercise.is_custom ? openSelectedEdit : undefined,
              onToggleHidden: canEditSelected ? toggleSelectedHidden : undefined,
              onMachines: openMachines,
            }
          : null,
    );
  }, [
    onDetailChange,
    browseFirst,
    fullProgress,
    selectedExercise,
    progressSessionCount,
    block?.name,
    backToExercises,
    onLeaveDetail,
    canMergeSelected,
    canEditSelected,
    openSelectedMerge,
    openSelectedEdit,
    toggleSelectedHidden,
    cardioRow,
    cardioSessionCount,
    cardioExercise,
    onExercisesMerged,
    openCardioMerge,
    toggleCardioHidden,
    openMachines,
  ]);
  useEffect(() => () => onDetailChange?.(null), [onDetailChange]);
  const libraryExercises = useMemo(
    () => (cardio ? [...strengthExercises, ...cardio.rows] : strengthExercises),
    [cardio, strengthExercises],
  );
  const librarySummaries = useMemo(
    () =>
      cardio?.summaries.length
        ? [
            ...libraryRowSummaries(
              exerciseLibrary.summaries ?? undefined,
              cardio.summaries,
            ).values(),
          ]
        : exerciseLibrary.summaries,
    [cardio, exerciseLibrary.summaries],
  );

  const progressScope = `${blockId ?? 'all'}:${block?.start_date ?? ''}:${block?.end_date ?? ''}`;
  function warmProgress(id: string) {
    if (!dataRevision || !canPrefetch() || !captureAccountCacheScope().owner) return;
    void readRevisionCached(`exercise-progress:${id}:${progressScope}`, dataRevision, () =>
      api.exerciseProgress(id, blockId),
    ).catch(() => undefined);
  }

  useEffect(() => {
    if (!exerciseId || libraryMode) return;
    let cancelled = false;
    setSessionPage(1);
    const cacheKey = `exercise-progress:${exerciseId}:${progressScope}`;
    const cached =
      progressAttempt === 0
        ? peekRevisionCached<ExerciseProgress>(cacheKey, dataRevision)
        : undefined;
    if (cached !== undefined) {
      setProgress(cached);
      setProgressError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setProgress(null);
    setProgressError(null);
    void readRevisionCached(
      cacheKey,
      dataRevision,
      () => api.exerciseProgress(exerciseId, blockId),
      { force: progressAttempt > 0 },
    )
      .then((nextProgress) => {
        if (!cancelled) setProgress(nextProgress);
      })
      .catch(() => {
        if (!cancelled) {
          setProgress(null);
          setProgressError('Could not load exercise progress.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    exerciseId,
    progressAttempt,
    machineChanges,
    dataRevision,
    libraryMode,
    browseFirst,
    blockId,
    progressScope,
  ]);

  useEffect(() => {
    if (!exerciseId || libraryMode) return;
    let cancelled = false;
    const cacheKey = `weight-mapping:${exerciseId}`;
    const cached = peekRevisionCached<WeightMapping>(cacheKey, dataRevision);
    if (cached !== undefined) {
      setMapping({ exerciseId, mapping: cached });
      return;
    }
    void readRevisionCached(cacheKey, dataRevision, () => api.getWeightMapping(exerciseId))
      .then((next) => {
        if (!cancelled) setMapping({ exerciseId, mapping: next });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [exerciseId, dataRevision, libraryMode, machineChanges]);

  const savedMachines = mapping?.machines.length ?? 0;
  const machineShown = machineButtonShown(selectedExercise?.equipment, savedMachines);
  const machineButton = machineButtonLabel(savedMachines);
  /** A machine was added, renamed, merged or deleted: the chips, chart and sessions name it. */
  function machinesChanged() {
    invalidateRevisionCache(`weight-mapping:${exerciseId}`);
    invalidateRevisionCache(`exercise-progress:${exerciseId}:`);
    setMachineChanges((changes) => changes + 1);
    void onRecordsChange?.();
  }

  const machineChoice = machineView.exerciseId === exerciseId ? machineView.view : 'all';
  const tableRecordIds = useMemo(
    () => exerciseRecordWorkoutIds(personalRecords, block, exerciseId),
    [personalRecords, exerciseId, block],
  );
  const {
    machineOptions,
    view,
    referenceMachine,
    points: viewPoints,
    defaultView,
    approx,
    leastHelp,
    heaviest: heaviestSetPoint,
    bestEstimate: estimatedOneRepMaxPoint,
    bestVolume: volumePoint,
    bestEstimatedOneRepMax,
    relativeBest,
    recordIds,
  } = useMemo(
    () => exerciseProgressView(progress, mapping, machineChoice, tableRecordIds),
    [progress, mapping, machineChoice, tableRecordIds],
  );
  const viewDates = useMemo(() => viewPoints.map((point) => point.workout_date), [viewPoints]);
  const chooseRange = useCallback((next: BodyTrendRange) => {
    setOpeningView(false);
    setDisplayRange(next);
  }, []);
  // A pinched or panned graph, kept for this exercise, block and machine view.
  const zoomKey = `${exerciseId}:${blockId ?? ''}:${machineChoice}`;
  const [savedZoom, setSavedZoom] = useState<{ key: string; zoom: ChartWindow } | null>(null);
  const chartZoom = savedZoom?.key === zoomKey ? savedZoom.zoom : null;
  const selectRange = useCallback(
    (next: BodyTrendRange) => {
      setSavedZoom(null);
      chooseRange(next);
    },
    [chooseRange],
  );
  const changeChartZoom = useCallback(
    (next: ChartWindow | null) => {
      setSavedZoom(next ? { key: zoomKey, zoom: next } : null);
      // The range chips follow a pinch to the nearest range; a block keeps its own tab.
      if (next && !blockId) chooseRange(chartWindowRange(next, viewDates));
    },
    [zoomKey, blockId, chooseRange, viewDates],
  );
  const chosenMetric = PROGRESS_METRICS.find((item) => item.value === metric)!;
  // On a lift that logs help, less weight is the better set.
  const lowest = progress !== null && lowerIsBetter(progress.exercise, metric);
  const metricInfo = lowest ? { ...chosenMetric, series: 'Least help' } : chosenMetric;
  // Until a range is chosen, the graph opens at the latest fresh start when that is more recent;
  // a chosen training block shows its own dates.
  const rangeStart = dateRangeForDates(viewDates, chartRange).start_date;
  const shownFrom =
    openingView && !block ? freshStartOpeningDate(rangeStart, freshStart) : rangeStart;
  const allSessions = useMemo(
    () => (progress ? progressPointsForChart(viewPoints, metric, 'all') : []),
    [progress, viewPoints, metric],
  );
  // The sessions in view: the range's, or a zoomed graph's.
  const inRange = chartZoom
    ? allSessions.filter((point) => chartWindowHas(chartZoom, point.workout_date))
    : progress
      ? progressPointsForChart(viewPoints, metric, chartRange, shownFrom)
      : [];
  // The graph holds every session, so a pinch can reach earlier ones; it marks a fresh start
  // whenever its view reaches it.
  const freshStartLine = freshStartMarker(freshStart, undefined, block);
  const weekly = !browseFirst && metric !== 'volume_kg' && chartRange !== '1m';
  const charted = useMemo(
    () => (weekly ? weeklyProgressPoints(allSessions, metric, lowest) : allSessions),
    [weekly, allSessions, metric, lowest],
  );
  const latestPoint = inRange.at(-1) ?? null;
  const firstPoint = inRange[0] ?? null;
  const change =
    latestPoint && firstPoint && latestPoint !== firstPoint
      ? latestPoint[metric] - firstPoint[metric]
      : null;
  const improvement = lowest && change !== null ? -change : change;
  const changePercent =
    change !== null && firstPoint && firstPoint[metric] > 0
      ? (change / firstPoint[metric]) * 100
      : null;
  const sessionsNewestFirst = viewPoints.slice().reverse();
  const sessionPages = Math.max(1, Math.ceil(sessionsNewestFirst.length / HISTORY_PAGE_SIZE));
  const currentSessionPage = Math.min(sessionPage, sessionPages);
  const sessionCountByYear = new Map(
    groupByYear(sessionsNewestFirst, (point) => point.workout_date).map((group) => [
      group.year,
      group.items.length,
    ]),
  );
  const formatMetric = (value: number) =>
    metric === 'volume_kg'
      ? Math.round(value).toLocaleString('en-GB')
      : Number(value.toFixed(1)).toLocaleString('en-GB');
  const formatMetricKg = (value: number) => formatMetric(weightFromKg(value, weightUnit));
  const chartPoints = useMemo<TrendPoint[]>(
    () =>
      charted.map((point) => ({
        date: point.workout_date,
        value: weightFromKg(point[metric], weightUnit),
        id: point.workout_id,
        detail: `${formatWeight(point.raw_best_weight_kg, weightUnit)} × ${point.best_reps}${point.best_rpe === null ? '' : ` @ RPE ${point.best_rpe}`}`,
      })),
    [charted, metric, weightUnit],
  );
  const chartMarker = useMemo(
    () => (freshStartLine ? { date: freshStartLine, label: FRESH_START_MARKER_LABEL } : null),
    [freshStartLine],
  );

  const friendsRanking = (
    <LiftLeaderboardCard
      exerciseId={exerciseId}
      revision={dataRevision}
      onOpenMember={onOpenMember}
    />
  );
  const rangeControls = (
    <div
      ref={rangeIndicatorRef}
      className="range-chips slide-indicator"
      role="tablist"
      aria-label="Exercise progress graph range"
    >
      {progressScopes(scopeBlock).map((scope) => (
        <button
          type="button"
          role="tab"
          key={scope}
          aria-selected={activeScope === scope}
          aria-label={
            scope === 'block'
              ? `${scopeBlock?.name} block`
              : TIME_RANGE_OPTIONS.find((option) => option.value === scope)?.label
          }
          className={activeScope === scope ? 'active' : ''}
          onClick={() => {
            if (scope === 'block') {
              if (scopeBlock) selectBlock(scopeBlock.id);
              return;
            }
            if (block) selectBlock('all');
            selectRange(scope);
          }}
        >
          {scope === 'block' ? 'Block' : RANGE_LABELS[scope]}
        </button>
      ))}
    </div>
  );

  return (
    <section
      className={`progress-screen ${embedded ? '' : 'content-page'}${browseFirst ? ' exercise-list-detail' : ''}`}
    >
      {browseFirst && fullProgress && !onDetailChange && (
        <button type="button" className="training-back text-link" onClick={backToExercises}>
          <Icon name="chevron-left" /> Exercises
        </button>
      )}
      {browseFirst && (
        <div ref={libraryRoot} hidden={!libraryMode || cardioId !== null}>
          <ExerciseLibraryList
            exercises={libraryExercises}
            exercisesProblem={exercisesProblem}
            library={{ ...exerciseLibrary, summaries: librarySummaries }}
            onIntent={
              // Cardio's page is drawn from sessions already loaded.
              libraryMode ? (id) => (isCardioRow(id) ? undefined : warmProgress(id)) : undefined
            }
            onCreate={onCreateExercise}
            addActions={cardioAddActions}
            onMerge={
              onExercisesMerged && exercises.some((item) => item.is_custom)
                ? () => setMergeRequest({})
                : undefined
            }
            onOpen={(id) => {
              openDetail(id, true);
              onDetailOpened?.(id);
              requestAnimationFrame(() => {
                if (onDetailChange) window.scrollTo({ top: 0, behavior: 'instant' });
                else libraryRoot.current?.parentElement?.scrollIntoView?.({ block: 'start' });
              });
            }}
          />
        </div>
      )}
      {mergeRequest && (
        <ExerciseMergeDialog
          exercises={exercises}
          initialSourceId={mergeRequest.sourceId}
          initialTargetId={mergeRequest.targetId}
          onClose={() => setMergeRequest(null)}
          onChanged={(exercise) => showSavedExercise(exercise)}
          onMerged={(sourceId, target) => {
            setMergeRequest(null);
            showToast('Exercises merged');
            setExerciseId(target.id);
            showSavedExercise(target, sourceId);
          }}
        />
      )}
      {editOpen && selectedExercise && (
        <ExerciseEditDialog
          exercise={selectedExercise}
          exercises={exercises}
          onClose={() => setEditOpen(false)}
          onSaved={(exercise) => {
            setEditOpen(false);
            showToast('Exercise updated');
            showSavedExercise(exercise);
          }}
        />
      )}
      {sessionId && selectedExercise && (
        <ExerciseSessionSheet
          key={sessionId}
          workoutId={sessionId}
          dataRevision={dataRevision}
          exercise={selectedExercise}
          onClose={() => setSessionId(null)}
          onOpenWorkout={() => {
            setSessionId(null);
            onOpenWorkout(sessionId, selectedExercise.id);
          }}
        />
      )}
      {cardioId !== null && (cardioRow ? renderCardio?.(cardioRow) : <LoadingState />)}
      <section
        className="exercise-progress-detail"
        aria-label="Full exercise progress"
        hidden={libraryMode}
      >
        {!onDetailChange && (
          <PageHeader
            headingLevel={embedded ? 2 : 1}
            eyebrow={
              selectedExercise
                ? [
                    selectedExercise.muscle_group,
                    selectedExercise.equipment,
                    progress
                      ? `${progress.points.length} ${progress.points.length === 1 ? 'session' : 'sessions'}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : 'Exercise progress'
            }
            title={selectedExercise?.name ?? 'Progress'}
            onOpenSettings={embedded ? undefined : onOpenSettings}
            actions={
              <>
                {selectedExercise && <ExerciseMuscleHelp exercise={selectedExercise} />}
                {selectedExercise && (
                  <ExerciseOptionsMenu
                    key={selectedExercise.id}
                    exerciseName={selectedExercise.name}
                    hidden={selectedExercise.hidden}
                    onMachines={openMachines}
                    onEdit={
                      canEditSelected && selectedExercise.is_custom ? openSelectedEdit : undefined
                    }
                    onMerge={canMergeSelected ? openSelectedMerge : undefined}
                    onToggleHidden={canEditSelected ? toggleSelectedHidden : undefined}
                  />
                )}
                {!browseFirst && (
                  <button
                    className="icon-button-pulse"
                    type="button"
                    aria-label="Select exercise"
                    onClick={() => setPickerRequest((request) => request + 1)}
                  >
                    <Icon name="search" />
                  </button>
                )}
              </>
            }
          />
        )}
        {canMergeSelected && selectedExercise && (
          <ExerciseMergeNudge
            key={selectedExercise.id}
            exercise={selectedExercise}
            exercises={exercises}
            onMerge={openSuggestedMerge}
          />
        )}
        {!browseFirst && (
          <section className="progress-controls">
            <ProgressExerciseSearch
              exercises={strengthExercises}
              exerciseId={exerciseId}
              onChange={setExerciseId}
              openRequest={pickerRequest}
            />
          </section>
        )}
        {exercisesProblem}
        {!strengthExercises.length && !exercisesProblem && (
          <EmptyState
            title="No exercises yet"
            body="Add a strength exercise to a workout to start tracking its progress."
          />
        )}
        {exerciseId && !progress && !progressError && <LoadingState />}
        {progressError && (
          <div className="exercise-progress-error" role="alert">
            <p>{progressError}</p>
            <button
              type="button"
              className="pulse-button link small"
              onClick={() => setProgressAttempt((attempt) => attempt + 1)}
            >
              Retry
            </button>
          </div>
        )}
        {machinesOpen && selectedExercise && (
          <SavedMachineSheet
            exercise={selectedExercise}
            weightUnit={weightUnit}
            onMachinesChange={machinesChanged}
            onWeightsSaved={(next) => {
              setMapping({ exerciseId: selectedExercise.id, mapping: next });
              // PRs are recalculated in the reference machine's weights.
              void onRecordsChange?.();
            }}
            onShowHistory={
              onShowMachineHistory &&
              ((machine) => {
                setMachinesOpen(false);
                onShowMachineHistory({ photo: machine, exerciseName: selectedExercise.name });
              })
            }
            onClose={() => setMachinesOpen(false)}
          />
        )}
        {progress && (
          <div className={loading ? 'progress-refreshing' : ''}>
            <div
              ref={metricIndicatorRef}
              className="segmented-control slide-indicator"
              role="tablist"
              aria-label="Progress metric"
            >
              {PROGRESS_METRICS.map((item) => (
                <button
                  type="button"
                  role="tab"
                  key={item.value}
                  aria-selected={metric === item.value}
                  className={metric === item.value ? 'active' : ''}
                  onClick={() => setMetric(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {(machineOptions.length > 0 || machineShown) && (
              <div className="progress-machine-filter">
                {machineOptions.length > 0 && (
                  <div className="progress-machine-chips" role="group" aria-label="Machine">
                    <button
                      type="button"
                      aria-pressed={view === 'all'}
                      onClick={() => setMachineView({ exerciseId, view: 'all' })}
                    >
                      {mapping?.enabled ? 'All machines ≈' : 'All machines'}
                    </button>
                    {machineOptions.map((machine) => (
                      <button
                        type="button"
                        key={machine.id}
                        aria-pressed={view === machine.id}
                        title={machine.caption}
                        onClick={() => setMachineView({ exerciseId, view: machine.id })}
                      >
                        {machine.caption}
                      </button>
                    ))}
                  </div>
                )}
                {machineShown && (
                  <MachineWeightTip mapping={mapping} onOpen={() => setMappingOpen(true)}>
                    <button
                      type="button"
                      className={`progress-machine-settings${mapping?.enabled ? ' is-on' : ''}`}
                      aria-haspopup="dialog"
                      aria-label={mapping?.enabled ? 'Machine, weights normalised' : machineButton}
                      onClick={openMachines}
                    >
                      <Icon name="camera" />
                      {machineButton}
                    </button>
                  </MachineWeightTip>
                )}
              </div>
            )}
            {mappingOpen && mapping && (
              <MachineWeightsDialog
                exerciseId={progress.exercise.id}
                exerciseName={progress.exercise.name}
                mapping={mapping}
                progress={progress}
                partialHistory={Boolean(blockId)}
                weightUnit={weightUnit}
                onClose={() => setMappingOpen(false)}
                onSaved={(next) => {
                  invalidateRevisionCache(`weight-mapping:${progress.exercise.id}`);
                  invalidateRevisionCache(`exercise-progress:${progress.exercise.id}:`);
                  setMapping({ exerciseId: progress.exercise.id, mapping: next });
                  setMappingOpen(false);
                  showToast('Machine weights saved');
                  // PRs are recalculated in the reference machine's weights.
                  void onRecordsChange?.();
                }}
              />
            )}
            {viewPoints.length ? (
              <>
                <section className={browseFirst ? 'pulse-card exercise-progress-chart' : undefined}>
                  <div className="progress-hero">
                    <div className="progress-hero-summary">
                      <strong className="progress-hero-value">
                        {latestPoint ? `${approx}${formatMetricKg(latestPoint[metric])}` : '–'}
                        <small>{weightUnit}</small>
                      </strong>
                      <p className="progress-hero-caption">
                        {latestPoint
                          ? `${metricInfo.series}${referenceMachine ? ` in ${referenceMachine.caption} weights` : ''} · latest session ${shortDate(latestPoint.workout_date)}`
                          : leastHelp && metric === 'estimated_1rm' && !allSessions.length
                            ? 'Needs a bodyweight check-in on Body'
                            : 'No sessions in this range'}
                      </p>
                      {change !== null && firstPoint && (
                        <p
                          className={`progress-delta ${improvement! > 0 ? 'up' : improvement! < 0 ? 'down' : ''}`}
                        >
                          <Icon name={change >= 0 ? 'up' : 'down'} />
                          {change >= 0 ? '+' : '−'}
                          {formatMetricKg(Math.abs(change))} {weightUnit}
                          {changePercent !== null &&
                            ` (${change >= 0 ? '+' : '−'}${Math.abs(changePercent).toFixed(1)}%)`}{' '}
                          since {dayMonth(firstPoint.workout_date)}
                        </p>
                      )}
                    </div>
                    {!browseFirst && selectedExercise && (
                      <ExerciseIcon exercise={selectedExercise} />
                    )}
                  </div>
                  {rangeControls}
                  <LandscapeChartFrame
                    title={`${progress.exercise.name} · ${metricInfo.series}${weekly ? ' (best per week)' : ''}`}
                    controls={null}
                    yearLines={crossesNewYear(inRange.map((point) => point.workout_date))}
                  >
                    {(expanded, close, showYearLines) => (
                      <TrendChart
                        points={chartPoints}
                        label={`${progress.exercise.name} ${metricInfo.series}${weekly ? ', best per week' : ''}`}
                        seriesLabel={
                          weekly
                            ? `${lowest ? 'Least help' : `Best ${metric === 'estimated_1rm' ? 'est. 1RM' : 'top weight'}`} that week`
                            : metricInfo.series
                        }
                        unit={weightUnit}
                        height={200}
                        fillHeight={expanded}
                        markRecords={metric !== 'volume_kg'}
                        recordDirection={lowest ? 'down' : 'up'}
                        formatValue={formatMetric}
                        viewStart={shownFrom}
                        zoom={chartZoom}
                        onZoomChange={changeChartZoom}
                        yearLines={showYearLines}
                        marker={chartMarker}
                        onSelect={
                          browseFirst
                            ? undefined
                            : (point) => {
                                if (!point.id) return;
                                close();
                                onOpenWorkout(point.id, progress.exercise.id);
                              }
                        }
                      />
                    )}
                  </LandscapeChartFrame>
                </section>
                <div>
                  {block && <p className="stat-grid-scope">In this block</p>}
                  <section
                    className="stat-grid"
                    aria-label={block ? 'Personal bests in this block' : 'Personal bests'}
                  >
                    <div>
                      <span>{leastHelp ? 'Least help' : 'Heaviest set'}</span>
                      <b className="num">
                        {heaviestSetPoint
                          ? bestSetLabel(heaviestSetPoint, leastHelp, approx, weightUnit)
                          : '–'}
                      </b>
                      <small>
                        {heaviestSetPoint
                          ? shortDate(heaviestSetPoint.workout_date)
                          : 'No sets yet'}
                      </small>
                    </div>
                    <div>
                      <span>Best est. 1RM</span>
                      <b className="num">
                        {leastHelp && !bestEstimatedOneRepMax
                          ? '–'
                          : `${approx}${formatWeight(bestEstimatedOneRepMax, weightUnit, 1)}`}
                      </b>
                      <small>
                        {estimatedOneRepMaxPoint
                          ? shortDate(estimatedOneRepMaxPoint.workout_date)
                          : 'Epley'}
                      </small>
                    </div>
                    <div>
                      <span>Best session volume</span>
                      <b className="num">
                        {volumePoint
                          ? `${approx}${formatWeight(volumePoint.volume_kg, weightUnit, 0)}`
                          : '–'}
                      </b>
                      <small>
                        {volumePoint ? shortDate(volumePoint.workout_date) : 'Working sets'}
                      </small>
                    </div>
                    <div>
                      <span>Load / bodyweight</span>
                      <b className="num">
                        {relativeBest?.relative_strength != null
                          ? `${approx}${relativeBest.relative_strength.toFixed(2)}× BW`
                          : '–'}
                      </b>
                      <small>
                        {relativeBest?.bodyweight_kg != null ? (
                          <>
                            {`at ${formatWeight(relativeBest.bodyweight_kg, weightUnit)} BW · `}
                            <time dateTime={relativeBest.workout_date}>
                              {shortDate(relativeBest.workout_date)}
                            </time>
                          </>
                        ) : (
                          'No bodyweight recorded'
                        )}
                      </small>
                    </div>
                  </section>
                  {friendsRanking}
                  <section
                    ref={sessionsRef}
                    className="pulse-card progress-sessions"
                    aria-label="Exercise session history"
                  >
                    <header className="pulse-card-header">
                      <h2>Sessions</h2>
                      <span>Best set · {metricInfo.label}</span>
                    </header>
                    {groupByYear(
                      sessionsNewestFirst.slice(
                        (currentSessionPage - 1) * HISTORY_PAGE_SIZE,
                        currentSessionPage * HISTORY_PAGE_SIZE,
                      ),
                      (point) => point.workout_date,
                    ).map((group) => (
                      <section
                        key={group.year}
                        className="session-year"
                        aria-labelledby={`session-year-${group.year}`}
                      >
                        <h3 className="session-year-header">
                          <span id={`session-year-${group.year}`} className="num">
                            {group.year}
                          </span>
                          <small>
                            {sessionCountByYear.get(group.year)}{' '}
                            {sessionCountByYear.get(group.year) === 1 ? 'session' : 'sessions'}
                          </small>
                        </h3>
                        <ul>
                          {group.items.map((point) => (
                            <li key={point.workout_id}>
                              <button
                                type="button"
                                aria-label={`View ${progress.exercise.name} in workout from ${prettyDate(point.workout_date)}`}
                                onClick={() =>
                                  browseFirst
                                    ? setSessionId(point.workout_id)
                                    : onOpenWorkout(point.workout_id, progress.exercise.id)
                                }
                              >
                                <span className="session-date">
                                  {shortDate(point.workout_date)}
                                  {recordIds.has(point.workout_id) &&
                                    (() => {
                                      const pointRecords = personalRecords.filter(
                                        (record) =>
                                          record.workout_id === point.workout_id &&
                                          record.exercise_id === exerciseId,
                                      );
                                      return (
                                        <em
                                          className={`pr-chip${pointRecords.some(isAllTimeRecord) ? ' is-all-time' : ''}`}
                                        >
                                          {defaultView ? recordBadgeLabel(pointRecords) : 'PR'}
                                        </em>
                                      );
                                    })()}
                                </span>
                                <span className="session-set num">
                                  {formatWeight(point.raw_best_weight_kg, weightUnit)} ×{' '}
                                  {point.best_reps}
                                  {point.best_rpe !== null && <small> @{point.best_rpe}</small>}
                                </span>
                                <b className="num">
                                  {leastHelp && !hasProgressValue(point, metric)
                                    ? '–'
                                    : `${approx}${formatMetricKg(point[metric])}`}
                                </b>
                                <Icon name="chevron-right" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                    <PaginationControls
                      currentPage={currentSessionPage}
                      totalPages={sessionPages}
                      onPageChange={setSessionPage}
                      label="session"
                      scrollTarget={sessionsRef}
                    />
                  </section>
                </div>
              </>
            ) : (
              <>
                {block ? (
                  // Nothing in this block yet: the tabs stay, so a longer range is one tap away.
                  <>
                    {rangeControls}
                    <EmptyState
                      title={`No sessions in ${block.name}`}
                      body="Choose a time range to see earlier sessions."
                    />
                  </>
                ) : (
                  <EmptyState
                    title="No data yet"
                    body="Complete this exercise in a workout to start its progress graph."
                  />
                )}
                {friendsRanking}
              </>
            )}
          </div>
        )}
      </section>
    </section>
  );
}

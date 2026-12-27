import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from './api';
import { useWorkoutTypes } from './workoutTypesContext';
import { builtinTypeColors, effectiveWorkoutType } from './workoutTypes';
import type { PlannedStart } from './PlannedDaySheet';
import { useWeightUnit } from './trainingPreferencesContext';
import type {
  BodyMeasurement,
  CardioSession,
  CardioSessionInput,
  DashboardData,
  Exercise,
  ExerciseCreateInput,
  MachinePhoto,
  PersonalRecord,
  SharedProfileSummary,
  TrackedWorkout,
  TrainingSplit,
  WorkoutCategory,
  WorkoutHistorySummary,
  WorkoutReactions,
  WorkoutTypeColors,
} from './types';
import { type OlderHistoryProps } from './WorkoutCalendar';
import { workoutTypeColor } from './dayColors';
import { WorkoutReactionControl } from './WorkoutReactionControl';
import { ExerciseMuscleHelp } from './ExerciseMuscleHelp';
import {
  MachineFilterBanner,
  MachineFilterPicker,
  type MachineFilter,
} from './MachineHistoryFilter';
import { CreateExerciseDialog } from './lazyScreens';
import { CachedTabPanel } from './CachedTabPanel';
import { cloneElement, type ComponentProps } from 'react';
import { SessionSearch } from './lazyScreens';
import { usePanelShown } from './panelShown';
import { useSessionSearch } from './useSessionSearch';
import { ExerciseOptionsMenu } from './ExerciseOptionsMenu';
import { type ExerciseLibraryState } from './useExerciseLibrary';
import { useSlidingIndicator } from './motionHooks';
import { motionReduced } from './motion';
import { type HistorySection } from './appNavigation';
import { PaginationControls } from './PaginationControls';
import { LIST_PAGE_SIZE } from './pagination';
import { Icon } from './Icon';
import { PageHeader } from './TodayScreen';
import {
  dayMonth,
  groupWorkoutsByWeek,
  loggedTotals,
  mostTrainedExerciseId,
  recordCountsByWorkout,
  sessionTemplateFromWorkout,
  weekGroupLabel,
  weekGroupSummary,
  workoutDisplayName,
  type SessionTemplate,
} from './trainingSummary';
import { localDate } from './utils';
import type { SharedWorkoutListProps } from './SharedProfiles';
import { Toast } from './Toast';
import {
  HISTORY_WEEKS_PER_PAGE,
  historyPageAnchor,
  historyPageCount,
  historyPageForDate,
  historyPageWindow,
  weekGroupPage,
} from './workoutHistory';
import { bodyweightOn } from './relativeStrength';
import { cardioLibrary } from './cardioLibrary';
import { cardioNotIn } from './cardioWorkout';
import type { FinishedWorkout } from './finishedWorkoutQueue';
import type { ExerciseAddAction } from './ExerciseAddMenu';
import { useCardioSessions } from './useCardioSessions';
import { cardioWorkoutForSharing } from './workoutCard';
import { CardioScreen, CardioWeekStrip, WorkoutShareCard } from './lazyScreens';
import { type ExerciseDetailHeader } from './ProgressScreen';
import { type SavedExerciseChange } from './savedExercise';
import { HistoryWorkoutCard } from './HistoryWorkoutCard';
import { InteractiveWorkoutCalendar } from './InteractiveWorkoutCalendar';
import type { ShowExerciseRef } from './ProgressScreen';
import { OverlayScreenHeader } from './OverlayScreenHeader';
import { EmptyState } from './EmptyState';
import { HOME_READS_SHOWN, missingRead, SCREEN_READS } from './homePendingReads';
import { HomeReadProblem, type HomeReadsView } from './HomeReadProblem';
import { LoadingState } from './LoadingState';
import { ProgressScreen } from './lazyScreens';

/** A fact that never breaks inside, so a line of them breaks between two. */
const wholeFact = (fact: string) => fact.replaceAll(' ', '\u00a0');

const categoryNames: Record<WorkoutCategory, string> = {
  upper: 'Upper body',
  lower: 'Lower body',
  push: 'Push',
  pull: 'Pull',
  full_body: 'Full body',
  cardio: 'Cardio',
  other: 'Other',
};

type HistoryWorkoutCardProps = ComponentProps<typeof HistoryWorkoutCard>;

export function HistoryScreen({
  exerciseLibrary,
  dataRevision,
  workouts,
  homeReads,
  syncingWorkoutIds = [],
  deletingWorkoutId = null,
  categoryColors,
  measurements,
  exercises,
  onEdit,
  onResume,
  onRepeat,
  startingWorkoutId = null,
  onDelete,
  personalRecords,
  onDataChange,
  onSaveCardio,
  onWorkoutDeleted,
  onExerciseSaved,
  onCreateExercise,
  initialOpenId,
  section,
  onSectionChange,
  onOpenExercise,
  onExerciseOpened,
  onExerciseShown,
  showExercise,
  onLeaveExercise,
  exerciseBackLabel = 'Back to exercises',
  onOpenMember,
  onOpenWorkout,
  initialExerciseId,
  openMachineWeights = false,
  onMachineWeightsOpened,
  initialMovementId,
  weekStartDay,
  heatmap,
  trainingSplit,
  historySummary,
  cardioTotal,
  cardioDates,
  olderHistory,
  activeWorkout,
  activeWorkoutDate,
  onResumeWorkout,
  onStartWorkout,
  onReplaceActiveWorkout,
  onEditSplit,
  onOpenSettings,
  accountActions,
  rootRequest = 0,
  hasCardio = false,
  cardioTrendRequest = 0,
}: {
  exerciseLibrary: ExerciseLibraryState;
  dataRevision: string | null;
  workouts: TrackedWorkout[];
  /** Where the dashboard and the workouts stand, so a missing one is never an empty log. */
  homeReads?: HomeReadsView;
  /** Finished workouts still syncing, shown from this device's copy without their actions. */
  syncingWorkoutIds?: string[];
  /** The workout that goes once its Undo has passed; `workouts` leaves it out already. */
  deletingWorkoutId?: string | null;
  categoryColors: WorkoutTypeColors;
  measurements: BodyMeasurement[];
  exercises: Exercise[];
  onEdit: (workout: TrackedWorkout) => void;
  onResume: (workout: TrackedWorkout) => void;
  /** Starts a new workout, today, with a saved one's exercises. */
  onRepeat: (template: SessionTemplate) => void;
  /** The workout whose repeat waits for the latest training. */
  startingWorkoutId?: string | null;
  onDelete: (workout: TrackedWorkout) => void;
  personalRecords: PersonalRecord[];
  onDataChange: () => Promise<void>;
  /** Stores a session from the cardio form on this device and sends it from there. */
  onSaveCardio?: (session: CardioSessionInput, sessionId: string) => FinishedWorkout;
  /** A cardio session's own workout was deleted from its list. */
  onWorkoutDeleted?: (workoutId: string) => void;
  onExerciseSaved?: (change: SavedExerciseChange) => void;
  onCreateExercise: (input: ExerciseCreateInput) => Promise<Exercise>;
  initialOpenId: string | null;
  section: HistorySection;
  /** `opened` when something on this screen led there, rather than its tab. */
  onSectionChange: (section: HistorySection, opened?: boolean) => void;
  onOpenExercise: (exerciseId: string) => void;
  /** An exercise was opened from the list of exercises. */
  onExerciseOpened?: (exerciseId: string) => void;
  /** The exercise whose page is open, whichever way it was opened, or null. */
  onExerciseShown?: (exerciseId: string | null) => void;
  /** Lets Back and Forward open and close an exercise's page. */
  showExercise?: ShowExerciseRef;
  /** The arrow over an exercise's page, and where it leads. */
  onLeaveExercise?: () => void;
  exerciseBackLabel?: string;
  onOpenMember?: (member: Pick<SharedProfileSummary, 'id' | 'display_name'>) => void;
  onOpenWorkout: (workoutId: string, exerciseId: string | null) => void;
  initialExerciseId: string | null;
  openMachineWeights?: boolean;
  onMachineWeightsOpened?: () => void;
  initialMovementId: string | null;
  weekStartDay: number;
  heatmap: DashboardData['heatmap'];
  trainingSplit: TrainingSplit | null;
  historySummary: WorkoutHistorySummary | null;
  /** Every cardio session logged, as Home counts them. */
  cardioTotal: number | null;
  /** Days of cardio saved without a workout, which count in their week. */
  cardioDates?: string[];
  olderHistory: OlderHistoryProps;
  activeWorkout: boolean;
  activeWorkoutDate: string | null;
  onResumeWorkout: () => void;
  onStartWorkout: (workoutDate?: string, start?: PlannedStart) => void;
  onReplaceActiveWorkout: (workoutDate: string, start?: PlannedStart) => void;
  onEditSplit?: () => void;
  onOpenSettings: () => void;
  accountActions?: ReactNode;
  /** Each increase closes cardio's pages (the tab bar's re-tap). */
  rootRequest?: number;
  /** The account has logged cardio, so Sessions keeps the place of its cardio week. */
  hasCardio?: boolean;
  /** Each increase opens the cardio trend page, where heart-rate zones are edited. */
  cardioTrendRequest?: number;
}) {
  const weightUnit = useWeightUnit();
  const [exerciseHeader, setExerciseHeader] = useState<ExerciseDetailHeader | null>(null);
  // Cardio's pages over Training: the log form (from the week strip or the library's + menu,
  // with any screenshot picked there) and the all-cardio trend with its zone goals.
  const [cardioPage, setCardioPage] = useState<
    { view: 'log'; screenshot?: File } | { view: 'trend' } | null
  >(() => (cardioTrendRequest ? { view: 'trend' } : null));
  const cardioPageScroll = useRef(0);
  const cardioImportInput = useRef<HTMLInputElement>(null);
  const [cardioShare, setCardioShare] = useState<CardioSession | null>(null);
  const openCardioPage = useCallback((page: NonNullable<typeof cardioPage>) => {
    cardioPageScroll.current = window.scrollY;
    setCardioPage(page);
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  }, []);
  const closeCardioPage = useCallback(() => {
    setCardioPage(null);
    requestAnimationFrame(() =>
      window.scrollTo({ top: cardioPageScroll.current, behavior: 'instant' }),
    );
  }, []);
  const handledTrendRequest = useRef(cardioTrendRequest);
  useEffect(() => {
    if (cardioTrendRequest === handledTrendRequest.current) return;
    handledTrendRequest.current = cardioTrendRequest;
    openCardioPage({ view: 'trend' });
  }, [cardioTrendRequest, openCardioPage]);
  const savedCardioSessions = useCardioSessions(dataRevision);
  // Cardio this device has not sent yet is in the library at once, as its workout is in Sessions.
  const cardioSessions = useMemo(
    () =>
      savedCardioSessions && [
        ...cardioNotIn(savedCardioSessions, workouts),
        ...savedCardioSessions,
      ],
    [savedCardioSessions, workouts],
  );
  const cardio = useMemo(
    () => (cardioSessions ? cardioLibrary(exercises, cardioSessions) : null),
    [cardioSessions, exercises],
  );
  const openExerciseId = exerciseHeader?.exercise.id ?? null;
  useEffect(() => onExerciseShown?.(openExerciseId), [onExerciseShown, openExerciseId]);
  useEffect(() => {
    if (rootRequest) setCardioPage(null);
  }, [rootRequest]);
  const [createExerciseOpen, setCreateExerciseOpen] = useState(false);
  const [createdExercise, setCreatedExercise] = useState<Exercise | null>(null);
  const openExerciseCreation = () => {
    setCreatedExercise(null);
    setCreateExerciseOpen(true);
  };
  const { types } = useWorkoutTypes();
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const [chosenHistoryPage, setChosenHistoryPage] = useState<number | null>(null);
  const [targetExerciseId, setTargetExerciseId] = useState<string | null>(
    initialOpenId ? initialExerciseId : null,
  );
  const [targetMovementId, setTargetMovementId] = useState<string | null>(
    initialOpenId ? initialMovementId : null,
  );
  const [expandedPhoto, setExpandedPhoto] = useState<MachinePhoto | null>(null);
  const [machineFilter, setMachineFilter] = useState<MachineFilter | null>(null);
  const [machinePickerOpen, setMachinePickerOpen] = useState(false);
  const [machineHistory, setMachineHistory] = useState<{
    photoId: string;
    workouts: TrackedWorkout[];
  } | null>(null);
  const [machineHistoryError, setMachineHistoryError] = useState<string | null>(null);
  const openFirstMachineWorkoutRef = useRef(false);
  const machineFilterRef = useRef<HTMLElement>(null);
  const [machinePage, setMachinePage] = useState(1);
  const machineListRef = useRef<HTMLElement>(null);
  const openWorkoutSummaryRef = useRef<HTMLButtonElement>(null);
  const targetExerciseRef = useRef<HTMLDivElement>(null);
  const revealWorkoutRef = useRef(initialOpenId !== null);
  const sessionListRef = useRef<HTMLDivElement>(null);
  const today = localDate();
  const machineFilterId = machineFilter?.photo.id ?? null;
  const machineWorkouts =
    machineHistory && machineHistory.photoId === machineFilterId ? machineHistory.workouts : null;
  const machinePages = Math.max(1, Math.ceil((machineWorkouts?.length ?? 0) / LIST_PAGE_SIZE));
  const currentMachinePage = Math.min(machinePage, machinePages);
  const { hasOlder, loadingOlder, olderError, onLoadOlder, historyStart } = olderHistory;
  const oldestWorkoutDate = [historySummary?.first_workout_date, workouts.at(-1)?.workout_date]
    .filter((date): date is string => Boolean(date))
    .sort()[0];
  const pageAnchor = historyPageAnchor(
    today,
    [historySummary?.last_workout_date, workouts[0]?.workout_date]
      .filter((date): date is string => Boolean(date))
      .sort()
      .at(-1),
  );
  const historyPages = historyPageCount(oldestWorkoutDate, pageAnchor, weekStartDay);
  // A workout opened from elsewhere starts on its page until another page is chosen.
  const targetWorkoutDate = initialOpenId
    ? workouts.find((item) => item.id === initialOpenId)?.workout_date
    : undefined;
  const historyPage = Math.min(
    historyPages,
    chosenHistoryPage ??
      (targetWorkoutDate ? historyPageForDate(targetWorkoutDate, pageAnchor, weekStartDay) : 1),
  );
  const pageWindow = historyPageWindow(pageAnchor, weekStartDay, historyPage);
  const pageNeedsOlder = hasOlder && pageWindow.start < historyStart;
  // Types switched off in the calendar legend leave the session list and its week totals too.
  const [hiddenTypes, setHiddenTypes] = useState<ReadonlySet<string>>(() => new Set());
  const weekGroups = useMemo(
    () =>
      groupWorkoutsByWeek(
        workouts.filter(
          (workout) =>
            workout.workout_date >= pageWindow.start &&
            (pageWindow.end === null || workout.workout_date <= pageWindow.end) &&
            !hiddenTypes.has(effectiveWorkoutType(workout, types).id),
        ),
        weekStartDay,
        hiddenTypes.has('cardio') ? [] : cardioDates,
      ),
    [cardioDates, hiddenTypes, pageWindow.end, pageWindow.start, types, weekStartDay, workouts],
  );
  const recordCounts = useMemo(() => recordCountsByWorkout(personalRecords), [personalRecords]);
  const search = useSessionSearch(
    usePanelShown() && section === 'history' && !cardioPage && !machineFilter,
  );
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const sectionIndicatorRef = useSlidingIndicator<HTMLDivElement>(section);
  // Each section stays mounted once opened, so switching back only reveals it instead of
  // rebuilding the calendar and charts.
  const [visitedSections, setVisitedSections] = useState(() => new Set<HistorySection>([section]));
  if (!visitedSections.has(section)) setVisitedSections(new Set([...visitedSections, section]));
  const defaultExerciseId = useMemo(
    () => mostTrainedExerciseId(workouts, today),
    [today, workouts],
  );
  // A session logged inside a workout is edited in that workout.
  const editCardioWorkout = (workoutId: string) => {
    const workout = workouts.find((item) => item.id === workoutId);
    if (workout) onEdit(workout);
    else onOpenWorkout(workoutId, null);
  };
  const cardioAddActions: ExerciseAddAction[] = [
    { label: 'Log cardio session', icon: 'pulse', run: () => openCardioPage({ view: 'log' }) },
    // The picker opens from the menu's own click; browsers refuse it from later code.
    {
      label: 'Import cardio screenshot',
      icon: 'camera',
      run: () => cardioImportInput.current?.click(),
    },
    { label: 'New exercise', icon: 'plus', run: openExerciseCreation },
  ];
  const reads = homeReads?.reads ?? HOME_READS_SHOWN;
  // The dashboard has the calendar's days and the total; the sessions are the workouts.
  const dashboardMissing = missingRead(reads, 'dashboard');
  const workoutsMissing = missingRead(reads, 'workouts');

  // Jumping to an older page reads earlier months, one chunk per loaded start, until that page's
  // weeks are loaded.
  useEffect(() => {
    if (section === 'history' && pageNeedsOlder && !loadingOlder && !olderError) onLoadOlder();
  }, [historyStart, loadingOlder, olderError, onLoadOlder, pageNeedsOlder, section]);

  function changeHistoryPage(page: number) {
    setChosenHistoryPage(page);
    setOpenId(null);
  }

  // Loaded from the server, so a machine last used long ago is found even when older history is
  // not loaded here. Reloads after edits, which replace the workouts list.
  useEffect(() => {
    if (!machineFilterId) return;
    let active = true;
    api
      .machinePhotoWorkouts(machineFilterId)
      .then((items) => {
        if (!active) return;
        setMachineHistoryError(null);
        setMachineHistory({ photoId: machineFilterId, workouts: items });
        if (openFirstMachineWorkoutRef.current) {
          openFirstMachineWorkoutRef.current = false;
          setOpenId(items[0]?.id ?? null);
        }
      })
      .catch((loadError: unknown) => {
        if (active)
          setMachineHistoryError(
            loadError instanceof Error
              ? loadError.message
              : 'Could not load the workouts for this machine.',
          );
      });
    return () => {
      active = false;
    };
  }, [machineFilterId, workouts]);

  useEffect(() => {
    if (!machineFilterId) return;
    const frame = window.requestAnimationFrame(() =>
      machineFilterRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [machineFilterId]);

  function filterByMachine(filter: MachineFilter) {
    setTargetMovementId(null);
    setMachinePickerOpen(false);
    setExpandedPhoto(null);
    setMachineHistoryError(null);
    setMachineFilter(filter);
    setMachinePage(1);
    setTargetExerciseId(filter.photo.exercise_id);
    setOpenId(null);
    openFirstMachineWorkoutRef.current = true;
  }

  function clearMachineFilter() {
    setTargetMovementId(null);
    setMachineFilter(null);
    setMachineHistory(null);
    setMachineHistoryError(null);
    setExpandedPhoto(null);
    setTargetExerciseId(null);
    setOpenId(null);
  }

  /** Opens a calendar day's workout as its session card, on its page, and scrolls to it. */
  function revealWorkout(workout: TrackedWorkout) {
    if (machineFilter) clearMachineFilter();
    setChosenHistoryPage(historyPageForDate(workout.workout_date, pageAnchor, weekStartDay));
    setTargetExerciseId(null);
    setTargetMovementId(null);
    setOpenId(workout.id);
    revealWorkoutRef.current = true;
  }

  function renderWorkoutCard(workout: TrackedWorkout) {
    return (
      <HistoryWorkoutCard
        key={workout.id}
        workout={workout}
        bodyweight={bodyweightOn(measurements, workout.workout_date)}
        open={openId === workout.id}
        summaryRef={openId === workout.id ? openWorkoutSummaryRef : null}
        targetExerciseId={targetExerciseId}
        targetMovementId={targetMovementId}
        targetExerciseRef={targetExerciseRef}
        categoryColor={
          workout.workout_type_id
            ? effectiveWorkoutType(workout, types).color
            : categoryColors[workout.category]
        }
        records={recordCounts.get(workout.id) ?? 0}
        personalRecords={personalRecords}
        activeWorkout={activeWorkout}
        expandedPhoto={expandedPhoto}
        onExpandPhoto={setExpandedPhoto}
        onFilterMachine={(photo, exerciseName) => filterByMachine({ photo, exerciseName })}
        machineFilterId={machineFilterId}
        showYear={machineFilter !== null || workout.workout_date.slice(0, 4) !== today.slice(0, 4)}
        onToggle={() => {
          setTargetMovementId(null);
          setTargetExerciseId(machineFilter ? machineFilter.photo.exercise_id : null);
          setOpenId((current) => (current === workout.id ? null : workout.id));
        }}
        onOpenExercise={onOpenExercise}
        {...(!syncingWorkoutIds.includes(workout.id) && {
          onRepeat: () => onRepeat(sessionTemplateFromWorkout(workout, weightUnit)),
          repeatStarting: startingWorkoutId === workout.id,
          onOpenCurrentWorkout: onResumeWorkout,
          onResume: () => onResume(workout),
          onEdit: () => onEdit(workout),
          onDelete: () => onDelete(workout),
          onPhotosChange: () => void onDataChange(),
        })}
      />
    );
  }

  /** The same card in the session search, which keeps its own open one. */
  function renderFoundCard(workout: TrackedWorkout, found: Partial<HistoryWorkoutCardProps>) {
    return cloneElement<HistoryWorkoutCardProps>(renderWorkoutCard(workout), {
      ...found,
      onFilterMachine: (photo, exerciseName) => {
        search.close();
        filterByMachine({ photo, exerciseName });
      },
    });
  }

  useEffect(() => {
    if (section !== 'history' || !revealWorkoutRef.current) return;
    const summary = openWorkoutSummaryRef.current;
    const exercise = targetExerciseId ? targetExerciseRef.current : null;
    const target = exercise ?? summary;
    if (!target) return;
    revealWorkoutRef.current = false;
    // The source sheet closes as History is revealed. Let its scroll lock and
    // the cached screen's layout settle before moving to the requested exercise.
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        target.focus({ preventScroll: true });
        target.scrollIntoView({
          behavior: motionReduced() ? 'instant' : 'smooth',
          block: exercise ? 'center' : 'start',
        });
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [section, openId, historyPage, targetExerciseId]);

  return (
    <section
      className={`history-screen content-page${cardioPage || (section === 'progress' && exerciseHeader) ? ' exercise-header-view' : ''}`}
    >
      <input
        ref={cardioImportInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        aria-label="Import cardio screenshot"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) openCardioPage({ view: 'log', screenshot: file });
        }}
      />
      {cardioShare && (
        <WorkoutShareCard
          workout={cardioWorkoutForSharing(cardioShare)}
          records={0}
          onClose={() => setCardioShare(null)}
        />
      )}
      {cardioPage ? (
        <OverlayScreenHeader
          title={cardioPage.view === 'log' ? 'Log cardio session' : 'Cardio trend'}
          subtitle={null}
          onBack={closeCardioPage}
          backLabel="Back to training"
        />
      ) : section === 'progress' && exerciseHeader ? (
        <OverlayScreenHeader
          title={exerciseHeader.exercise.name}
          subtitle={[
            exerciseHeader.exercise.kind === 'cardio'
              ? 'Cardio'
              : wholeFact(exerciseHeader.exercise.muscle_group),
            // A block-scoped count names its block; the equipment makes room for it.
            exerciseHeader.blockName ? null : wholeFact(exerciseHeader.exercise.equipment ?? ''),
            exerciseHeader.sessionCount === null
              ? null
              : `${wholeFact(`${exerciseHeader.sessionCount} ${exerciseHeader.sessionCount === 1 ? 'session' : 'sessions'}`)}${exerciseHeader.blockName ? ` in ${exerciseHeader.blockName}` : ''}`,
          ]
            .filter(Boolean)
            .join('\u00a0\u00b7 ')}
          onBack={exerciseHeader.onBack}
          backLabel={exerciseBackLabel}
          actions={
            <>
              {exerciseHeader.exercise.kind !== 'cardio' && (
                <ExerciseMuscleHelp exercise={exerciseHeader.exercise} />
              )}
              <ExerciseOptionsMenu
                key={exerciseHeader.exercise.id}
                exerciseName={exerciseHeader.exercise.name}
                hidden={exerciseHeader.exercise.hidden}
                onMachines={exerciseHeader.onMachines}
                onEdit={exerciseHeader.onEdit}
                onMerge={exerciseHeader.onMerge}
                onToggleHidden={exerciseHeader.onToggleHidden}
              />
            </>
          }
        />
      ) : (
        <>
          <PageHeader
            eyebrow={
              dashboardMissing
                ? 'Your workouts'
                : loggedTotals(historySummary, cardioTotal, workouts)
            }
            title="Training"
            onOpenSettings={onOpenSettings}
            accountActions={accountActions}
          />
          <div
            ref={sectionIndicatorRef}
            className="segmented-control slide-indicator"
            role="tablist"
            aria-label="Training sections"
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'history'}
              className={section === 'history' ? 'active' : ''}
              onClick={() => onSectionChange('history')}
            >
              Sessions
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'progress'}
              className={section === 'progress' ? 'active' : ''}
              data-guide-target="progress"
              onClick={() => onSectionChange('progress')}
            >
              Exercises
            </button>
          </div>
        </>
      )}
      {createExerciseOpen && (
        <CreateExerciseDialog
          exercises={exercises}
          categoryLabels={categoryNames}
          initialName=""
          initialCategory=""
          onCreate={onCreateExercise}
          onCreated={(exercise) => {
            setCreateExerciseOpen(false);
            setCreatedExercise(exercise);
          }}
          onUseExisting={(exercise) => {
            setCreateExerciseOpen(false);
            onOpenExercise(exercise.id);
          }}
          onClose={() => setCreateExerciseOpen(false)}
        />
      )}
      {createdExercise && (
        <Toast
          id={createdExercise.id}
          message={`${createdExercise.name} added`}
          action={{
            label: 'Open',
            run: () => {
              setCreatedExercise(null);
              onOpenExercise(createdExercise.id);
            },
          }}
          dismissLabel="Dismiss exercise notification"
          onDismiss={() => setCreatedExercise(null)}
        />
      )}
      {cardioPage && (
        <CardioScreen
          key={cardioPage.view}
          view={cardioPage.view}
          screenshot={cardioPage.view === 'log' ? cardioPage.screenshot : undefined}
          dataRevision={dataRevision}
          exercises={exercises}
          workouts={workouts}
          onSaveSession={onSaveCardio}
          onWorkoutDeleted={onWorkoutDeleted}
          onDataChange={onDataChange}
          onOpenWorkout={(workoutId) => onOpenWorkout(workoutId, null)}
          onEditWorkout={editCardioWorkout}
          onClose={closeCardioPage}
          onShare={setCardioShare}
        />
      )}
      {visitedSections.has('progress') && (
        <CachedTabPanel active={section === 'progress' && !cardioPage}>
          <ProgressScreen
            cardio={cardio}
            cardioAddActions={cardioAddActions}
            renderCardio={(machine) => (
              <CardioScreen
                key={machine.id}
                view="machine"
                machine={machine}
                dataRevision={dataRevision}
                exercises={exercises}
                workouts={workouts}
                onWorkoutDeleted={onWorkoutDeleted}
                onDataChange={onDataChange}
                onOpenWorkout={(workoutId) => onOpenWorkout(workoutId, null)}
                onEditWorkout={editCardioWorkout}
                onShare={setCardioShare}
              />
            )}
            exerciseLibrary={exerciseLibrary}
            dataRevision={dataRevision}
            exercises={exercises}
            exercisesProblem={
              homeReads && missingRead(reads, 'exercises') ? (
                <HomeReadProblem view={homeReads} names={SCREEN_READS.progress} loadingLine />
              ) : undefined
            }
            personalRecords={personalRecords}
            measurements={measurements}
            onOpenWorkout={(workoutId, exerciseId) => onOpenWorkout(workoutId, exerciseId)}
            embedded
            browseFirst
            onDetailChange={setExerciseHeader}
            onDetailOpened={onExerciseOpened}
            onLeaveDetail={onLeaveExercise}
            showDetail={showExercise}
            onCreateExercise={openExerciseCreation}
            onExercisesMerged={onDataChange}
            onExerciseSaved={onExerciseSaved}
            onRecordsChange={onDataChange}
            onShowMachineHistory={(machine) => {
              filterByMachine(machine);
              onSectionChange('history', true);
            }}
            onOpenMember={onOpenMember}
            initialExerciseId={initialExerciseId}
            openMachineWeights={openMachineWeights}
            onMachineWeightsOpened={onMachineWeightsOpened}
            defaultExerciseId={defaultExerciseId}
            onOpenSettings={onOpenSettings}
          />
        </CachedTabPanel>
      )}
      {visitedSections.has('history') && (
        <CachedTabPanel active={section === 'history' && !cardioPage}>
          {!machineFilter && (
            <CardioWeekStrip
              view="week"
              hasCardio={hasCardio}
              dataRevision={dataRevision}
              exercises={exercises}
              workouts={workouts}
              onDataChange={onDataChange}
              onOpenWorkout={(workoutId) => onOpenWorkout(workoutId, null)}
              onLog={() => openCardioPage({ view: 'log' })}
              onTrend={() => openCardioPage({ view: 'trend' })}
            />
          )}
          {machineFilter ? (
            <section ref={machineFilterRef} className="machine-filter-results">
              <MachineFilterBanner
                filter={machineFilter}
                workoutDates={machineWorkouts?.map((workout) => workout.workout_date) ?? null}
                loading={machineWorkouts === null}
                error={machineHistoryError}
                today={today}
                onChange={() => setMachinePickerOpen(true)}
                onClear={clearMachineFilter}
              />
              {machineWorkouts && machineWorkouts.length > 0 && (
                <section
                  ref={machineListRef}
                  className="history-week"
                  aria-label="Workouts on this machine"
                >
                  <header className="history-week-header">
                    <h2>On this machine</h2>
                    <span className="num">Newest first</span>
                  </header>
                  <div className="history-week-list">
                    {machineWorkouts
                      .slice(
                        (currentMachinePage - 1) * LIST_PAGE_SIZE,
                        currentMachinePage * LIST_PAGE_SIZE,
                      )
                      .map(renderWorkoutCard)}
                  </div>
                  <PaginationControls
                    currentPage={currentMachinePage}
                    totalPages={machinePages}
                    onPageChange={(page) => {
                      setMachinePage(page);
                      setOpenId(null);
                    }}
                    label="machine workout"
                    scrollTarget={machineListRef}
                  />
                </section>
              )}
            </section>
          ) : (
            <>
              {/* One card speaks for whichever of the calendar and the sessions is missing. */}
              {homeReads && (
                <HomeReadProblem
                  view={homeReads}
                  names={SCREEN_READS.history}
                  loadingLine={!!dashboardMissing}
                />
              )}
              {!dashboardMissing && (
                <section
                  className="history-calendar-panel calendar-panel pulse-card"
                  aria-label="Workout calendar"
                >
                  <header className="pulse-card-header history-calendar-header">
                    <h2>Calendar</h2>
                    {(workouts.length > 0 || hasOlder) && (
                      <button
                        type="button"
                        className="history-machine-filter"
                        aria-label="Filter by machine"
                        title="Filter by machine"
                        aria-haspopup="dialog"
                        onClick={() => setMachinePickerOpen(true)}
                      >
                        <Icon name="filter" />
                      </button>
                    )}
                  </header>
                  <InteractiveWorkoutCalendar
                    entries={heatmap}
                    workouts={workouts}
                    olderHistory={olderHistory}
                    split={trainingSplit}
                    categoryColors={categoryColors}
                    activeWorkout={activeWorkout}
                    activeWorkoutDate={activeWorkoutDate}
                    onResumeWorkout={onResumeWorkout}
                    onEditWorkout={onEdit}
                    onOpenWorkout={revealWorkout}
                    onStartWorkout={onStartWorkout}
                    onReplaceActiveWorkout={onReplaceActiveWorkout}
                    onEditSplit={onEditSplit}
                    hiddenCategories={hiddenTypes}
                    onHiddenCategoriesChange={setHiddenTypes}
                  />
                </section>
              )}
              {!dashboardMissing &&
                workoutsMissing === 'waiting' &&
                homeReads?.wait === 'opening' && <LoadingState message="Loading your workouts…" />}
              {!dashboardMissing && !workoutsMissing && !workouts.length && !hasOlder && (
                <EmptyState
                  title={cardioTotal ? 'No workouts yet' : 'Your log is empty'}
                  body="Your completed workouts will show up here."
                  action="Start a workout"
                  onAction={() => onStartWorkout()}
                />
              )}
              {(workouts.length > 0 || (hasOlder && !workoutsMissing)) && (
                <div className="history-session-pages" ref={sessionListRef}>
                  <button
                    ref={searchButtonRef}
                    type="button"
                    className="session-search-open"
                    aria-label="Search sessions"
                    title="Search sessions"
                    aria-haspopup="dialog"
                    onClick={search.open}
                  >
                    <Icon name="search" />
                  </button>
                  {pageNeedsOlder ? (
                    <div className="history-page-status" role={olderError ? 'alert' : 'status'}>
                      {olderError ? (
                        <>
                          <p>{olderError}</p>
                          <button
                            type="button"
                            className="pulse-button secondary"
                            onClick={onLoadOlder}
                          >
                            Retry loading older workouts
                          </button>
                        </>
                      ) : (
                        <p>Loading older workouts…</p>
                      )}
                    </div>
                  ) : weekGroups.length ? (
                    weekGroups.map((group) => {
                      const label = weekGroupLabel(group.weekStart, today, weekStartDay);
                      return (
                        <section className="history-week" key={group.weekStart} aria-label={label}>
                          <header className="history-week-header">
                            <h2>{label}</h2>
                            <span className="num">{weekGroupSummary(group, weightUnit)}</span>
                          </header>
                          <div className="history-week-list">
                            {group.workouts.map(renderWorkoutCard)}
                          </div>
                        </section>
                      );
                    })
                  ) : (
                    <div className="history-page-status">
                      <p>
                        No workouts{' '}
                        {historyPage === 1
                          ? 'this week or last week'
                          : `from ${dayMonth(pageWindow.start)} to ${dayMonth(pageWindow.end ?? today)} ${(pageWindow.end ?? today).slice(0, 4)}`}
                      </p>
                    </div>
                  )}
                  <PaginationControls
                    currentPage={historyPage}
                    totalPages={historyPages}
                    onPageChange={changeHistoryPage}
                    label="workout history"
                    scrollTarget={sessionListRef}
                  />
                </div>
              )}
            </>
          )}
          {machinePickerOpen && (
            <MachineFilterPicker
              today={today}
              onSelect={filterByMachine}
              onClose={() => setMachinePickerOpen(false)}
            />
          )}
          {search.view && (
            <SessionSearch
              view={search.view}
              onChange={search.onChange}
              workouts={workouts}
              exercises={exercises}
              loadedFrom={hasOlder ? historyStart : null}
              deletingWorkoutId={deletingWorkoutId}
              categoryColors={categoryColors}
              weekStartDay={weekStartDay}
              today={today}
              renderCard={renderFoundCard}
              returnFocus={searchButtonRef}
              onClose={search.close}
            />
          )}
        </CachedTabPanel>
      )}
    </section>
  );
}

/**
 * A profile's shared workouts, grouped by week like History but read-only, two weeks with
 * workouts to a page. Older workouts are read as later pages need them.
 */
/** A workout nobody has reacted to or commented on. */
const NO_REACTIONS: WorkoutReactions = { counts: [], yours: null, comment_count: 0 };

export function SharedWorkoutHistory({
  workouts,
  focusWorkoutId,
  focusMovementId,
  personalRecords,
  onFilterMachine,
  hasMore = false,
  loadingMore = false,
  loadMoreFailed = false,
  onLoadMore,
  categoryColors: viewerColors,
  weekStartDay,
  workoutTypes,
  reactions,
  onReactionsChange,
  owner,
}: SharedWorkoutListProps & { categoryColors: WorkoutTypeColors; weekStartDay: number }) {
  // Draw the member's own colours, as their calendar does, rather than the viewer's.
  const categoryColors = useMemo(
    () => (workoutTypes ? builtinTypeColors(workoutTypes) : viewerColors),
    [viewerColors, workoutTypes],
  );
  const [chosenPage, setChosenPage] = useState<number | null>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [openId, setOpenId] = useState<string | null>(focusWorkoutId ?? null);
  // One workout's reaction picker or comment thread is open at a time.
  const [discussing, setDiscussing] = useState<string | null>(null);
  const summaryRef = useRef<HTMLButtonElement>(null);
  const revealed = useRef(false);
  const [expandedPhoto, setExpandedPhoto] = useState<MachinePhoto | null>(null);
  const targetExerciseRef = useRef<HTMLDivElement>(null);
  const today = localDate();
  const weekGroups = useMemo(
    () => groupWorkoutsByWeek(workouts, weekStartDay),
    [weekStartDay, workouts],
  );
  const recordCounts = useMemo(() => recordCountsByWorkout(personalRecords), [personalRecords]);
  // A linked workout opens on its page until another page is chosen.
  const focusWeek = focusWorkoutId
    ? weekGroups.findIndex((group) => group.workouts.some((item) => item.id === focusWorkoutId))
    : -1;
  const {
    page,
    start: pageStart,
    end: pageEnd,
    needsMore: pageNeedsMore,
    totalPages,
  } = weekGroupPage(
    weekGroups.length,
    chosenPage ?? Math.max(0, Math.floor(focusWeek / HISTORY_WEEKS_PER_PAGE)),
    hasMore,
  );
  const pageWeeks = weekGroups.slice(pageStart, pageEnd);
  // Until every workout has loaded, the pager counts the pages read so far and leaves a gap after.
  const loadedPages =
    totalPages ?? Math.max(page + 1, Math.ceil(weekGroups.length / HISTORY_WEEKS_PER_PAGE));
  const pageLoading = pageNeedsMore && !loadMoreFailed;

  useEffect(() => {
    if (pageNeedsMore && !loadingMore && !loadMoreFailed) onLoadMore?.();
  }, [loadMoreFailed, loadingMore, onLoadMore, pageNeedsMore, workouts.length]);

  /** Takes the pager's 1-based page. */
  function changePage(next: number) {
    setChosenPage(Math.max(0, next - 1));
    setOpenId(null);
  }

  useEffect(() => {
    if (!focusWorkoutId || revealed.current || !summaryRef.current) return;
    let frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        // An exercise opened from the feed is centred and outlined in its open workout.
        const exercise = focusMovementId ? targetExerciseRef.current : null;
        const target = exercise ?? summaryRef.current;
        if (!target) return;
        revealed.current = true;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ behavior: 'instant', block: exercise ? 'center' : 'start' });
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusWorkoutId, focusMovementId, workouts]);

  return (
    <div className="shared-workout-pages" ref={pagesRef}>
      {pageWeeks.length === 0 && (
        <div className="history-page-status" role="status">
          <p>{loadMoreFailed ? 'Older workouts could not load.' : 'Loading older workouts…'}</p>
        </div>
      )}
      {pageWeeks.map((group) => {
        const label = weekGroupLabel(group.weekStart, today, weekStartDay);
        return (
          <section className="history-week" key={group.weekStart} aria-label={label}>
            <header className="history-week-header">
              <h2>{label}</h2>
            </header>
            <div className="history-week-list">
              {group.workouts.map((workout) => (
                <HistoryWorkoutCard
                  key={workout.id}
                  shared
                  linked={workout.id === focusWorkoutId}
                  workout={workout}
                  open={openId === workout.id}
                  summaryRef={workout.id === focusWorkoutId ? summaryRef : null}
                  targetExerciseId={null}
                  targetMovementId={
                    workout.id === focusWorkoutId ? (focusMovementId ?? null) : null
                  }
                  targetExerciseRef={targetExerciseRef}
                  categoryColor={workoutTypeColor(
                    effectiveWorkoutType(workout, workoutTypes),
                    categoryColors,
                  )}
                  records={recordCounts.get(workout.id) ?? 0}
                  personalRecords={personalRecords}
                  activeWorkout={false}
                  expandedPhoto={expandedPhoto}
                  onExpandPhoto={setExpandedPhoto}
                  onFilterMachine={onFilterMachine}
                  onToggle={() =>
                    setOpenId((current) => (current === workout.id ? null : workout.id))
                  }
                  discussion={
                    reactions && onReactionsChange && owner ? (
                      <WorkoutReactionControl
                        ownWorkout={owner.is_you}
                        workoutId={workout.id}
                        subject={`${owner.is_you ? 'Your' : `${owner.display_name}’s`} ${workoutDisplayName(workout)}`}
                        reactions={reactions[workout.id] ?? NO_REACTIONS}
                        open={discussing === workout.id}
                        onOpenChange={(value) =>
                          setDiscussing((current) =>
                            value ? workout.id : current === workout.id ? null : current,
                          )
                        }
                        onChange={(next) => onReactionsChange(workout.id, next)}
                      />
                    ) : null
                  }
                />
              ))}
            </div>
          </section>
        );
      })}
      <PaginationControls
        label="workout"
        currentPage={page + 1}
        totalPages={loadedPages}
        hasMore={totalPages === null && !(pageNeedsMore && loadMoreFailed)}
        busy={pageLoading}
        scrollTarget={pagesRef}
        onPageChange={changePage}
      />
    </div>
  );
}

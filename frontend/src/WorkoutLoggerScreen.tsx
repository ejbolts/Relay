import { TipSlot, useTips } from './Tips';
import { prepareWorkoutAutoSave, sharedWorkoutFinishFields } from './activeWorkoutSync';
import { useWorkoutAutoSaveMinutes, workoutAutoSaveMinutes } from './workoutAutoSaveChoice';
import { REMOTE_WORKOUT_APPLIED } from './activeWorkoutEvents';
import {
  extendInactiveWorkoutFinishAt,
  inactiveWorkoutEndAt,
  inactiveWorkoutFinishAt,
  MAX_INACTIVE_WORKOUT_MS,
} from './activeWorkoutTimeout';
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type {
  PointerEvent as ReactPointerEvent,
  ReactNode,
  RefObject,
  SetStateAction,
} from 'react';
import { flushSync } from 'react-dom';
import { api } from './api';
import { SetDragHandle } from './SetDragHandle';
import { hasUnassignedMachineSets, movementWithMachines } from './setMachines';
import { WorkoutNavigationArrows, type WorkoutNavigation } from './WorkoutBrowser';
import { missingFigures, type MissingRead } from './homePendingReads';
import { useWorkoutTypes } from './workoutTypesContext';
import { effectiveWorkoutType } from './workoutTypes';
import {
  useDefaultRest,
  useExtraRepsEnabled,
  useTrainingPreferences,
  useWeightUnit,
} from './trainingPreferencesContext';
import { WeightInput } from './WeightInput';
import { formatWeight, formatWeightNumber, weightUnitName } from './weightUnits';
import type {
  BodyMeasurement,
  CardioScreenshotScan,
  Exercise,
  ExerciseCreateInput,
  ExerciseHistoryBaseline,
  MachinePhoto,
  MachineSetting,
  TrackedSet,
  Routine,
  TrackedWorkout,
  TrainingSplit,
  WorkoutCategory,
  WorkoutInput,
  WorkoutRecommendation,
  WorkoutType,
  WorkoutTypeColors,
} from './types';
import { workoutTypeColor } from './dayColors';
import { BorderLossDialog } from './BorderLossDialog';
import { hasLoss } from './borderImpact';
import { WorkoutEditKeptOpen } from './editAwardLoss';
import { useBorderImpact } from './useBorderImpact';
import { focusIfLost } from './dialogFocus';
import { PopupDialog } from './PopupDialog';
import { RemoveExerciseDialog } from './RemoveExerciseDialog';
import { SetEntryConfirmationDialog } from './SetEntryConfirmationDialog';
import { WorkoutNameDialog } from './WorkoutNameDialog';
import { ExerciseIcon } from './ExerciseIcon';
import { ExercisePicker } from './ExercisePicker';
import { SupersetPicker } from './SupersetPicker';
import { WarmupOnlyFinishDialog, type WarmupOnlyMovement } from './WarmupOnlyFinishDialog';
import {
  countWarmupsAsWorking,
  loggedOnlyWarmups,
  warmupOnlyMovements as warmupOnly,
} from './workingSetCheck';
import { footerCollapseFinishes, foldedMovementSummary, workingSetsDone } from './movementFold';
import {
  machineTipEligible,
  readdsRemovedSet,
  replacesRemovedExercise,
  savedWorkoutCount,
  type TipRemoval,
} from './tipTriggers';
import { PlateCalculatorDialog } from './lazyScreens';
import { barTypeForExercise } from './plateLoading';
import { ExerciseMuscleHelp } from './ExerciseMuscleHelp';
import type { ExerciseMachineChoices } from './exerciseMachineChoices';
import {
  EXTRA_REP_KINDS,
  extraRepsLabel,
  extraRepsText,
  hasExtraReps,
  tracksExtraReps,
  type ExtraRepField,
} from './extraReps';
import { type MuscleSetsWeek } from './liveMuscleSets';
import { lastDoneShort } from './machineHistory';
import { BEFORE_APP_REFRESH_EVENT } from './appUpdates';
import { cardioSetUpdateFromScan } from './cardioScreenshot';
import { CardioSetScreenshotUpload } from './CardioSetScreenshotUpload';
import {
  cardioMinutes,
  cardioSetFacts,
  cardioTotals,
  isCardioOnly,
  isSingleCardioEntry,
  lengthIsCardioTime,
} from './cardioEditor';
import { CardioEntryForm, CardioSetFields, CardioTimeInput } from './CardioSetFields';
import { hasUnreadableTime, showUnreadableTime, UNREADABLE_TIME } from './unreadableTime';
import { ConfettiBurst } from './ConfettiBurst';
import { ExerciseReorderSheet } from './lazyScreens';
import { ExerciseSwapSheet } from './lazyScreens';
import { swapMovementExercise } from './exerciseSwap';
import {
  movementRemovedMessage,
  removeMovement,
  undoMovementChange,
  type MovementChange,
} from './movementChanges';
import { RestTimeSelect } from './RestTimeSelect';
import { SetRestControl } from './SetRestControl';
import { SetInsertButton, SetInsertRow } from './SetInsertButton';
import { cancelRestTimerPushSchedule, restSecondsLeft } from './restTimer';
import {
  dismissRestTimerNotifications,
  existingPhonePushSubscription,
  PHONE_PUSH_PREFERENCE_EVENT,
  pushNotificationsSupported,
  showRestTimerNotification,
} from './push';
import { useCollapseAnimation, useExpandAnimation, useFlipAnimation } from './motionHooks';
import { usesMachine } from './exerciseMachines';
import { MachineChooser } from './MachineChooser';
import { WorkoutTypeSwapDialog } from './WorkoutTypeSwapDialog';
import { applyWorkoutTypeSwap, workoutTypeChange, type WorkoutTypeOffer } from './workoutTypeSwap';
import { loadSplitRoutine } from './splitRoutineRequest';
import { useDetailsMenu } from './menuDismiss';
import { motionReduced } from './motion';
import { showWholeMenu } from './menuInView';
import {
  RPE_OPTIONS,
  SET_KINDS,
  setKindOf,
  setKindUpdate,
  setNames,
  setNumberLabels,
} from './setFieldValues';
import { MovementNoteDialog } from './MovementNoteDialog';
import { isSecondHalf, type Tap } from './setTickGuard';
import { SwipeToDeleteSetRow } from './SwipeToDeleteSetRow';
import { markSetAdded } from './setRowEntrance';
import { selectInputValue } from './selectInputValue';
import { matchingLastSessionSet } from './lastSessionSet';
import { readStoredRestTimer, restoreRestTimer, writeStoredRestTimer } from './liveRestTimer';
import {
  referenceSetWeight,
  unusualSetEntryWarning,
  usualExerciseReps,
  type SetEntryWarning,
} from './setEntryConfirmation';
import { Icon } from './Icon';
import { shortDate, type SessionTemplate } from './trainingSummary';
import {
  historyOnMachine,
  lastWorkingSessionSets,
  machineAliases,
  movementHistory,
  machineSuggestionSource,
  recentExerciseHistory,
  withSuggestedSets,
  type ExerciseHistoryEntry,
} from './exerciseHistory';
import { exerciseLastDoneDates } from './exerciseLastDone';
import { storedExercise } from './missingExercises';
import { typeSessionTemplate } from './routines';
import { progressionHint, progressionTarget } from './repProgression';
import { exerciseIconFor } from './exerciseIcons';
import { usesLiveClock } from './workoutResume';
import {
  formatMinutesDuration,
  formatSeconds,
  formatWorkoutTimeRange,
  localDate,
  mergeUniqueById,
  reorder,
  workoutDurationMinutes,
  workoutTimeInputValue,
} from './utils';
import { InactiveWorkoutDialog } from './lazyScreens';
import {
  LiveWorkoutDuration,
  RestDoneBell,
  WorkoutHeaderMeta,
  WorkoutTimerDock,
  type LiveWorkoutClock,
} from './WorkoutRestTimer';
import { nextSetAfterRest } from './restComplete';
import { LiveWorkoutHeader } from './LiveWorkoutHeader';
import { hasLikelyDuplicateMachines } from './machineUsage';
import { Toast, useToastPlacement } from './Toast';
import type { LiveWorkoutSummary } from './liveWorkoutSummary';
import { WorkoutTimeEditor } from './lazyScreens';
import { correctedSessionSeconds, workoutTimeSoFarSeconds } from './workoutTimeCorrection';
import { useDiscardChangesGuard, type LeaveGuard } from './WorkoutEditGuard';
import { useTellUnsaved, useUnsavedWorkoutChanges } from './workoutEditChanges';
import { WeeklySetsShelf, type WeeklySetsUpdate } from './WeeklySetsShelf';
import { shelfAfterExerciseComplete, shelfAfterSetUpdate } from './weeklySetsUpdate';
import {
  activeElapsedSeconds,
  draftPause,
  pauseWorkout,
  resumeWorkout,
  withElapsedSeconds,
  type WorkoutPause,
} from './workoutPause';
import {
  readActiveWorkoutDraft,
  writeActiveWorkoutDraft,
  type ActiveWorkoutDraft,
} from './workoutDraft';
import { completeRemainingSets, hasRecordedPerformance } from './workoutSets';
import { restIsSuggestion, restRowShown, restToAdd } from './workoutRestHistory';
import { movementWithAddedSet } from './workoutSetInsert';
import {
  checkWorkoutFinish,
  finishedWorkoutInput as finishedWorkoutInputRule,
  liveWorkoutIdentity,
  setsTickedOnSave,
  type WorkoutFinishCheck,
  type WorkoutFinishState,
} from './workoutFinish';
import { finishReward } from './nextReward';
import { movementAfterSetUpdate, setUpdateEffects } from './workoutSetUpdate';
import { refillStart, rememberStart, type StartedRows } from './startRefill';
import { useHeldWhileTyping, useStartRefill } from './useExerciseInHand';
import { suggestedSetsForPickedExercise, templateDraftMovements } from './workoutStartMovements';
import { workoutNameForCategory } from './workoutCategory';
import {
  machineSelection,
  moveMovementTo,
  restoreWorkoutDraftMovements,
  savedWorkoutMovements,
  type WorkoutDraftMovement as DraftMovement,
  type WorkoutDraftSet as DraftSet,
} from './workoutMovements';
import {
  applySupersetSelection,
  clearSuperset,
  keepSupersetTogether,
  isSupersetUpNext,
  nextInSupersetRound,
  supersetGroupName,
  withTemplateSupersets,
} from './workoutSupersets';
import { PrDetailDialog } from './lazyScreens';
import {
  calculateScopedDraftPrs,
  draftPrDetail,
  machineFactorsOf,
  initialPrCelebrations,
  isAllTimePr,
  newPrCelebrations,
  prBadgeLabel,
  prToastLines,
  type PrToastEntry,
} from './workoutPr';
import { finishGreeting, finishLifts, finishTip, type DescribeFinish } from './finishLines';
import { bodyweightOn, heaviestSetLine, loadKind } from './relativeStrength';
import './relativeStrength.css';
import './extraReps.css';
import { useTrainingBlocks } from './trainingBlocksContext';
import { loggedSetCount as loggedSetCountRule } from './workoutAutoSave';
import { finishQuestion, unfinishedSetsLabel, workoutSetCounts } from './workoutSetCounts';
import { numberOrNull, prettyDate, wholeNumberOrNull } from './appShared';
import type { PartnerPalette } from './trainTogetherTheme';
import { type TrainTogetherController } from './useTrainTogether';
import { TrainTogetherDeck } from './TrainTogetherDeck';
import { TrainTogetherPaceStrip } from './TrainTogetherPaceStrip';
import { HistoryWorkoutCard, HistorySetFlow, MovementNotes } from './HistoryWorkoutCard';
import { useBackLayer } from './overlayBack';
import { OverlayScreenHeader } from './OverlayScreenHeader';

type SetField = 'weight' | 'reps' | ExtraRepField | 'duration' | 'distance' | 'rpe' | 'notes';

/** Each exercise's history before `before`, the start of the window loaded at the time. */
export type HistoryBaselines = {
  before: string;
  byExercise: Map<string, ExerciseHistoryBaseline>;
};

function setTypeTitle(item: Pick<DraftSet, 'set_type' | 'warmup' | 'failed'>): string {
  return SET_KINDS.find((option) => option.kind === setKindOf(item))?.label ?? 'Working set';
}

function moveItem<T>(items: T[], from: number, to: number): T[] {
  return reorder(items, from, to);
}

function BrowsedWorkoutDetails({
  workout,
  bodyweight,
  categoryColor,
}: {
  workout: TrackedWorkout;
  bodyweight?: number | null;
  categoryColor: string;
}) {
  const [photo, setPhoto] = useState<MachinePhoto | null>(null);
  const targetRef = useRef<HTMLDivElement>(null);
  return (
    <div className="browse-history-content">
      <HistoryWorkoutCard
        detailsOnly
        bodyweight={bodyweight}
        workout={workout}
        open
        summaryRef={null}
        targetExerciseId={null}
        targetExerciseRef={targetRef}
        categoryColor={categoryColor}
        records={0}
        personalRecords={[]}
        activeWorkout
        expandedPhoto={photo}
        onExpandPhoto={setPhoto}
        onToggle={() => {}}
      />
    </div>
  );
}

export function WorkoutLogger({
  exercises,
  restoredDraftMovements,
  categoryColors,
  recommendation,
  trainingSplit = null,
  template,
  startCategory = null,
  startType = null,
  initialDate,
  initialWorkout,
  readOnly = false,
  navigation,
  resumingWorkout,
  currentBodyweight,
  measurements = [],
  historicalWorkouts,
  historyMissing = null,
  historyBaselines = null,
  restTimerEnabled,
  showRestTimes,
  weeklySets,
  onExerciseHistory,
  onMachineWeightsSaved,
  onEditSplit,
  onExerciseFavorite,
  onCreateExercise,
  onSave,
  onShow,
  activeStartedAt,
  onClose,
  workoutEditGuard,
  unsavedEdit,
  saveNote,
  onDelete,
  onRestTimerChange,
  onRestDoneChange,
  restGoRequest = 0,
  screenVisible = true,
  inForeground = true,
  onLiveSummaryChange,
  trainTogether,
  trainPalettes = [],
  onOpenTrainSheet,
  onLogForPartner,
  onLeaveTrainSession,
}: {
  exercises: Exercise[];
  restoredDraftMovements: DraftMovement[];
  categoryColors: WorkoutTypeColors;
  recommendation: WorkoutRecommendation | null;
  /** The active split, whose day for a newly chosen type names its exercises. */
  trainingSplit?: TrainingSplit | null;
  template: SessionTemplate | null;
  /** A type chosen before starting, such as Cardio from the Start menu. */
  startCategory?: WorkoutCategory | null;
  startType?: WorkoutType | null;
  initialDate: string;
  initialWorkout: TrackedWorkout | null;
  readOnly?: boolean;
  navigation: WorkoutNavigation;
  resumingWorkout: TrackedWorkout | null;
  currentBodyweight: number | null;
  measurements?: BodyMeasurement[];
  /** Loaded recent workouts; `historyBaselines` condenses everything older. */
  historicalWorkouts: TrackedWorkout[];
  /** Set while those workouts are still on their way, or could not be loaded. */
  historyMissing?: MissingRead | null;
  historyBaselines?: HistoryBaselines | null;
  restTimerEnabled: boolean;
  showRestTimes: boolean;
  /** This week's live working-set credits, for the shelf a logged working set opens. */
  weeklySets?: MuscleSetsWeek;
  onExerciseHistory: (exerciseId: string) => void;
  /** Normalising changed, which works out personal records again. */
  onMachineWeightsSaved?: () => void;
  /** Opens the split editor from the workout's options; Back returns to the workout. */
  onEditSplit?: () => void;
  onExerciseFavorite: (exerciseId: string, isFavorite: boolean) => Promise<void>;
  onCreateExercise: (input: ExerciseCreateInput) => Promise<Exercise>;
  /** `describe` says what a live workout achieved, for the pop-up that follows it. */
  onSave: (payload: WorkoutInput, describe?: DescribeFinish) => Promise<void>;
  /** Opens the workout screen from wherever the app is. */
  onShow: () => void;
  activeStartedAt: number | null;
  onClose: () => void;
  /** Given to the editor of a saved workout, so Back can ask before discarding its changes. */
  workoutEditGuard?: RefObject<LeaveGuard | null>;
  /** Kept true while a saved workout's editor holds changes, also while they are being saved. */
  unsavedEdit?: RefObject<boolean>;
  /** Said beside Save: what is waiting for this edit. */
  saveNote?: string;
  onDelete: () => void;
  /** When the rest ends, or null without one, for the countdown on the tab bar. */
  onRestTimerChange?: (endsAt: number | null) => void;
  /** When a finished rest started waiting for the next set, or null, for the tab bar's bell. */
  onRestDoneChange?: (endedAt: number | null) => void;
  /** Each increase opens the workout at the set after the finished rest. */
  restGoRequest?: number;
  /** False while the workout is minimised behind another tab. */
  screenVisible?: boolean;
  /** False while another person's workout is in the foreground (partner logging mode). */
  inForeground?: boolean;
  onLiveSummaryChange: (summary: LiveWorkoutSummary) => void;
  trainTogether?: TrainTogetherController;
  trainPalettes?: PartnerPalette[];
  onOpenTrainSheet?: () => void;
  onLogForPartner?: (partnerId: string) => void;
  onLeaveTrainSession?: () => void;
}) {
  const { config: trainingBlocks } = useTrainingBlocks();
  const weightUnit = useWeightUnit();
  const defaultRest = useDefaultRest();
  const restoredDraft = useState(() => (initialWorkout ? null : readActiveWorkoutDraft()))[0];
  const [name, setName] = useState(
    initialWorkout?.name ?? restoredDraft?.name ?? resumingWorkout?.name ?? '',
  );
  // Keep the selected start day even when the workout finishes after midnight.
  const [workoutDate, setWorkoutDate] = useState(
    initialWorkout?.workout_date ??
      restoredDraft?.workoutDate ??
      resumingWorkout?.workout_date ??
      initialDate,
  );
  const workoutBodyweight = bodyweightOn(
    measurements,
    workoutDate,
    initialWorkout ? currentBodyweight : null,
  );
  const [category, setCategory] = useState<WorkoutCategory>(
    initialWorkout?.category ??
      restoredDraft?.category ??
      resumingWorkout?.category ??
      startCategory ??
      template?.category ??
      recommendation?.category ??
      'push',
  );
  const workoutTypes = useWorkoutTypes();
  const [customTypeId, setCustomTypeId] = useState<string | null>(
    initialWorkout?.workout_type_id ??
      restoredDraft?.workoutTypeId ??
      resumingWorkout?.workout_type_id ??
      (startType?.is_custom ? startType.id : null) ??
      template?.sourceWorkout.workout_type_id ??
      null,
  );
  const [workoutTypeExplicit, setWorkoutTypeExplicit] = useState(
    restoredDraft?.workoutTypeExplicit ??
      Boolean(initialWorkout || resumingWorkout || customTypeId || startCategory),
  );
  const selectedType = effectiveWorkoutType(
    {
      category,
      workout_type_id: customTypeId,
      workout_type:
        initialWorkout?.workout_type ??
        resumingWorkout?.workout_type ??
        template?.sourceWorkout.workout_type,
    },
    workoutTypes.types,
  );
  const typeOptions = workoutTypes.types.filter(
    (type) =>
      !type.archived || (type.id === selectedType.id && Boolean(initialWorkout || resumingWorkout)),
  );
  function chooseWorkoutType(id: string) {
    const type = workoutTypes.types.find((item) => item.id === id);
    if (!type) return;
    const automaticNames = ['', `${selectedType.name} workout`, workoutNameForCategory(category)];
    if (automaticNames.includes(name.trim())) setName('');
    setCustomTypeId(type.is_custom ? type.id : null);
    setCategory(type.is_custom ? 'other' : (type.id as WorkoutCategory));
    setWorkoutTypeExplicit(true);
    // A question still waiting on the split's plan belongs to the type this one replaces.
    typeSwapRequest.current += 1;
    // An empty workout takes on the exercises saved to its new type; logged work is never replaced.
    const saved = workoutTypes.savedExercises[type.id];
    if (!readOnly && saved?.length && movements.length === 0)
      setMovements(
        startMovements(
          typeSessionTemplate(type, saved, type.name, workoutDate, weightUnit).exercises,
        ),
      );
    else if (!initialWorkout && !readOnly && type.id !== selectedType.id) void offerTypeSwap(type);
  }
  // The split's plan is fetched as the workout opens, so a change of type asks straight away.
  const splitWithPlan =
    !initialWorkout && !readOnly && trainingSplit?.enabled && trainingSplit.routine_id
      ? trainingSplit
      : null;
  const splitRoutine = useRef<Routine | null>(null);
  useEffect(() => {
    if (!splitWithPlan) return;
    let current = true;
    void loadSplitRoutine(splitWithPlan)
      .then((routine) => {
        if (current) splitRoutine.current = routine;
      })
      .catch(() => undefined);
    return () => {
      current = false;
      splitRoutine.current = null;
    };
  }, [splitWithPlan]);
  /** Asks whether to bring in the new type's exercises; the type itself has already changed. */
  async function offerTypeSwap(type: WorkoutType) {
    const request = typeSwapRequest.current;
    // Without the plan after a short wait, the type's other exercises are offered.
    const routine = splitWithPlan
      ? await Promise.race([
          loadSplitRoutine(splitWithPlan).catch(() => null),
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2_000)),
        ])
      : null;
    if (request !== typeSwapRequest.current) return;
    const { offer, message } = workoutTypeChange({
      type,
      movements: latestMovements.current,
      routine,
      workouts: historicalWorkouts,
      savedExercises: workoutTypes.savedExercises,
      today: workoutDate,
      weightUnit,
    });
    setTypeSwap(offer);
    if (message) showChangeToast(message);
  }
  function swapTypeExercises() {
    if (!typeSwap) return;
    setTypeSwap(null);
    const drafts = templateMovements(typeSwap.swap.added);
    const before = latestMovements.current;
    const after = applyWorkoutTypeSwap(before, typeSwap.swap, drafts);
    // Switched already, by a second tap or on another phone: the first Undo stands.
    const rows = (items: DraftMovement[]) => items.map((movement) => movement.key).join();
    if (rows(before) === rows(after)) return;
    showChangeToast(typeSwap.doneMessage, { before, after });
    setMovements(after);
  }
  useEffect(() => {
    if (
      workoutTypes.loading ||
      workoutTypes.error ||
      initialWorkout ||
      resumingWorkout ||
      workoutTypeExplicit
    )
      return;
    if (!selectedType.archived) return;
    const first = workoutTypes.types.find((type) => !type.archived);
    if (!first) return;
    setCategory(first.is_custom ? 'other' : (first.id as WorkoutCategory));
    setCustomTypeId(first.is_custom ? first.id : null);
  }, [
    initialWorkout,
    resumingWorkout,
    selectedType.archived,
    workoutTypeExplicit,
    workoutTypes.loading,
    workoutTypes.error,
    workoutTypes.types,
  ]);
  const [skipHighRepWarning, setSkipHighRepWarning] = useState(
    restoredDraft?.skipHighRepWarning ?? false,
  );
  const [notes, setNotes] = useState(
    initialWorkout?.notes ?? restoredDraft?.notes ?? resumingWorkout?.notes ?? '',
  );
  const [durationOverrideMinutes, setDurationOverrideMinutes] = useState<number | null>(
    restoredDraft?.durationOverrideMinutes ?? null,
  );
  const [chosenDurationMinutes, setChosenDurationMinutes] = useState(
    initialWorkout?.duration_minutes ?? 0,
  );
  const [startTime, setStartTime] = useState(
    workoutTimeInputValue(initialWorkout?.start_time ?? null),
  );
  const [endTime, setEndTime] = useState(workoutTimeInputValue(initialWorkout?.end_time ?? null));
  const [started] = useState<StartedRows>(() => new WeakMap());
  function startMovements(items: SessionTemplate['exercises']): DraftMovement[] {
    const drafts = templateMovements(items);
    rememberStart(started, items, drafts);
    return drafts;
  }
  const sourceWorkout = initialWorkout ?? (restoredDraft ? null : resumingWorkout);
  const tips = useTips();
  const recentRemoval = useRef<TipRemoval | null>(null);
  const [movements, showMovements] = useState<DraftMovement[]>(() =>
    sourceWorkout
      ? savedWorkoutMovements(sourceWorkout, () => crypto.randomUUID())
      : restoredDraft
        ? restoredDraftMovements
        : startMovements(template?.exercises ?? []),
  );
  // The exercises as they are now. What is drawn can be a moment older, when another device's
  // edit or a suggestion has just arrived, so a tap works from these.
  const latestMovements = useRef(movements);
  const setMovements = useCallback((change: SetStateAction<DraftMovement[]>) => {
    const next = typeof change === 'function' ? change(latestMovements.current) : change;
    latestMovements.current = next;
    showMovements(next);
  }, []);
  const typeSwapRequest = useRef(0);
  const [typeSwap, setTypeSwap] = useState<WorkoutTypeOffer | null>(null);
  /** Draft rows for planned or last-session exercises, with sets suggested from history. */
  function templateMovements(items: SessionTemplate['exercises']): DraftMovement[] {
    const newKey = () => crypto.randomUUID();
    const drafts = templateDraftMovements(items, {
      workouts: historicalWorkouts,
      historyBaselines,
      date: initialDate,
      weightUnit,
      defaultRest,
      newKey,
    });
    const archivedIds = new Set(exercises.filter((item) => item.hidden).map((item) => item.id));
    return withTemplateSupersets(drafts, items, archivedIds, newKey);
  }
  const [pickerOpen, setPickerOpen] = useState(false);
  const movementStackRef = useRef<HTMLDivElement>(null);
  const animateAddedMovements = useFlipAnimation(
    movementStackRef,
    movements.map((movement) => movement.key).join('|'),
  );
  const [switchingMovementKey, setSwitchingMovementKey] = useState<string | null>(null);
  const [swapSheetMovementKey, setSwapSheetMovementKey] = useState<string | null>(null);
  // The exercise with logged sets that Remove exercise asks about first.
  const [removingMovementKey, setRemovingMovementKey] = useState<string | null>(null);
  const removingMovement = movements.find((movement) => movement.key === removingMovementKey);
  // The exercise whose menu opened the reorder sheet, marked in its list.
  const [reorderFromKey, setReorderFromKey] = useState<string | null>(null);
  /** The toast after exercises were swapped, removed or could not be, and what its Undo reverts. */
  const [changeToast, setChangeToast] = useState<{
    id: number;
    message: string;
    change: MovementChange | null;
    duration: 'quick' | 'important';
  } | null>(null);
  const showChangeToast = (
    message: string,
    change: MovementChange | null = null,
    duration: 'quick' | 'important' = 'quick',
  ) => setChangeToast((current) => ({ id: (current?.id ?? 0) + 1, message, change, duration }));
  const swapSheetMovement = swapSheetMovementKey
    ? (movements.find((movement) => movement.key === swapSheetMovementKey) ?? null)
    : null;
  const [supersetPickerKey, setSupersetPickerKey] = useState<string | null>(null);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [finishConfirmationOpen, setFinishConfirmationOpen] = useState(false);
  const [warmupReviewOpen, setWarmupReviewOpen] = useState(false);
  /** Why the open finish confirmation cannot save yet. */
  const [finishBlocker, setFinishBlocker] = useState<string | null>(null);
  const [nameEditorOpen, setNameEditorOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState(name);
  const [saving, setSaving] = useState(false);
  // Decided as the editor opens, so nothing moves when an exercise is added or removed.
  const cardioFirst =
    useState(() => Boolean(initialWorkout) && isCardioOnly(movements))[0] && !readOnly;
  // While a cardio session's length is only its cardio time, correcting that time corrects both.
  const [lengthFollowsCardio, setLengthFollowsCardio] = useState(
    () => initialWorkout !== null && lengthIsCardioTime(initialWorkout, movements),
  );
  const editedDurationMinutes =
    (lengthFollowsCardio && cardioMinutes(movements)) || chosenDurationMinutes;
  function changeEditedDuration(minutes: number) {
    setLengthFollowsCardio(false);
    setChosenDurationMinutes(minutes);
  }
  const unsavedChanges = useUnsavedWorkoutChanges(Boolean(initialWorkout) && !readOnly, {
    name,
    workoutDate,
    category,
    customTypeId,
    notes,
    durationMinutes: editedDurationMinutes,
    startTime,
    endTime,
    movements,
  });
  useTellUnsaved(unsavedChanges, unsavedEdit);
  const discardChangesDialog = useDiscardChangesGuard({
    hasLooseText: () => hasUnreadableTime(movementStackRef.current),
    guard: workoutEditGuard,
    unsaved: unsavedChanges && !saving,
    message: 'Your changes to this workout will be lost.',
    onDiscard: onClose,
  });
  const [errorShown, setErrorShown] = useState<{ message: string } | null>(null);
  const error = errorShown?.message ?? null;
  const errorRef = useRef<HTMLDivElement>(null);
  /** Says why the workout isn't saved, each time anew. */
  const setError = (message: string | null) => setErrorShown(message === null ? null : { message });
  useEffect(() => {
    // The buttons that save can be far below the message.
    if (errorShown)
      errorRef.current?.scrollIntoView?.({
        block: 'center',
        behavior: motionReduced() ? 'auto' : 'smooth',
      });
  }, [errorShown]);
  const [machineAssignmentError, setMachineAssignmentError] = useState<string | null>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const [detailsOpen, setDetailsOpen] = useState(Boolean(initialWorkout));
  const detailsRef = useRef<HTMLElement>(null);
  const detailsBodyId = useId();
  useCollapseAnimation(detailsRef, detailsOpen);
  // In the editor for a saved workout they start open and are part of the page.
  useBackLayer(detailsOpen && !initialWorkout, () => setDetailsOpen(false), detailsRef);
  const startedAt = useState(() => restoredDraft?.startedAt ?? activeStartedAt ?? Date.now())[0];
  // Paused time is left out of the live time and the saved duration; the real start is kept.
  const [pause, setPause] = useState<WorkoutPause>(() => draftPause(restoredDraft));
  // Logged after its day: the time spent typing it in is not how long it took.
  const loggedLater =
    !initialWorkout &&
    !usesLiveClock({ startedAt, workoutDate, durationOverrideMinutes: null, pause });
  // Until a time is set nothing runs there: no rest counts down and there is nothing to pause.
  const timersRun = !loggedLater || durationOverrideMinutes !== null;
  const workoutPaused = !initialWorkout && timersRun && pause.pausedAt !== null;
  const [timeEditorOpen, setTimeEditorOpen] = useState(false);
  const clientSessionId = useState(() => restoredDraft?.clientSessionId ?? crypto.randomUUID())[0];
  const draftPersistedRef = useRef(Boolean(restoredDraft));
  const isCurrentDraft = useCallback(() => {
    if (!draftPersistedRef.current) return true;
    const current = readActiveWorkoutDraft();
    return (
      current?.startedAt === startedAt &&
      (!current.clientSessionId || current.clientSessionId === clientSessionId)
    );
  }, [clientSessionId, startedAt]);
  const resumedWorkoutId = restoredDraft?.resumingWorkoutId ?? resumingWorkout?.id ?? null;
  const previousDurationMinutes = useState(
    () => restoredDraft?.previousDurationMinutes ?? resumingWorkout?.duration_minutes ?? 0,
  )[0];
  // The saved version these entries were loaded from. A save names it, so the server can refuse
  // to replace a version another device has saved since.
  const baseRevision = useState(
    () =>
      initialWorkout?.revision ??
      restoredDraft?.resumingWorkoutRevision ??
      resumingWorkout?.revision,
  )[0];
  const initialActivity = useState(() => {
    const lastActiveAt = Math.max(
      startedAt,
      restoredDraft?.lastActiveAt ?? restoredDraft?.updatedAt ?? startedAt,
    );
    const normalFinishAt = inactiveWorkoutFinishAt(startedAt, lastActiveAt);
    const legacyDraftAlreadyOverdue =
      restoredDraft !== null &&
      restoredDraft.inactiveFinishAt === undefined &&
      Date.now() >= startedAt + MAX_INACTIVE_WORKOUT_MS;
    return {
      lastActiveAt,
      finishAt:
        restoredDraft?.inactiveFinishAt ??
        (legacyDraftAlreadyOverdue ? startedAt + MAX_INACTIVE_WORKOUT_MS : normalFinishAt),
    };
  })[0];
  const lastActiveAtRef = useRef(initialActivity.lastActiveAt);
  const inactiveFinishAtRef = useRef(initialActivity.finishAt);
  const savingRef = useRef(false);
  const autoSaveWorkoutRef = useRef<() => WorkoutInput | null>(() => null);
  const autoSaveMinutes = useWorkoutAutoSaveMinutes();
  const autoSaveMinutesRef = useRef(autoSaveMinutes);
  const preparingFinishRef = useRef(false);
  // Another device's exercises are stored before they are shown; only a change on top of them needs
  // storing again.
  const storedRemotely = useRef<DraftMovement[] | null>(null);
  useEffect(() => {
    if (initialWorkout) return;
    const apply = (event: Event) => {
      const draft = (event as CustomEvent<ActiveWorkoutDraft | null>).detail;
      if (!draft || draft.clientSessionId !== clientSessionId || savingRef.current) return;
      const restored = restoreWorkoutDraftMovements(draft.movements, exercises);
      if (!restored) return;
      storedRemotely.current = restored;
      lastActiveAtRef.current = draft.lastActiveAt ?? draft.startedAt;
      inactiveFinishAtRef.current =
        draft.inactiveFinishAt ?? inactiveWorkoutFinishAt(draft.startedAt, lastActiveAtRef.current);
      setName(draft.name);
      setWorkoutDate(draft.workoutDate);
      setCategory(draft.category);
      setCustomTypeId(draft.workoutTypeId ?? null);
      setWorkoutTypeExplicit(draft.workoutTypeExplicit ?? false);
      setSkipHighRepWarning(draft.skipHighRepWarning ?? false);
      setNotes(draft.notes);
      setDurationOverrideMinutes(draft.durationOverrideMinutes ?? null);
      setMovements(restored);
      setPause(draftPause(draft));
    };
    window.addEventListener(REMOTE_WORKOUT_APPLIED, apply);
    return () => window.removeEventListener(REMOTE_WORKOUT_APPLIED, apply);
  }, [clientSessionId, exercises, initialWorkout, setMovements]);
  // An inactive workout is never saved unasked: it waits for Save, Resume or Discard.
  const [inactivePromptOpen, setInactivePromptOpen] = useState(false);
  const hasLoggedSetRef = useRef(false);
  const persistDraftRef = useRef<() => boolean>(() => false);
  // A rest running when the app reloaded carries on from where it was.
  const restoredRest = useState(() =>
    restoreRestTimer(
      initialWorkout ? null : readStoredRestTimer(),
      clientSessionId,
      Date.now(),
      startedAt,
    ),
  )[0];
  const [restLeft, setRestLeft] = useState(restoredRest.secondsLeft);
  // When a running rest ends: the rest pill counts the seconds down itself, so the logger only
  // re-renders when a rest starts, changes or ends rather than every second.
  const [restEndsAt, setRestEndsAt] = useState<number | null>(
    restoredRest.timer && restoredRest.timer.pausedLeft == null ? restoredRest.timer.endsAt : null,
  );
  // Each new rest opens the pill; hiding it tucks the countdown into the bottom-edge notch.
  const [restTotal, setRestTotal] = useState(restoredRest.totalSeconds);
  const [restHidden, setRestHidden] = useState(false);
  // A finished rest becomes the "GO" pill until the next set is logged, it is used or dismissed.
  const [restDone, setRestDone] = useState<{ endedAt: number; movementKey: string | null } | null>(
    restoredRest.done,
  );
  // The exercise (or the first of its superset) whose logged set started the rest.
  const restMovementKeyRef = useRef<string | null>(restoredRest.movementKey);
  const restNotificationEndpointRef = useRef<string | null>(null);
  const activeRestTimerRef = useRef<{
    id: string;
    endsAt: number;
    /** Seconds left when the workout was paused; null while the rest is counting down. */
    pausedLeft: number | null;
    serverScheduled: boolean;
    pendingSchedules: Set<Promise<void>>;
  } | null>(
    restoredRest.timer && {
      ...restoredRest.timer,
      serverScheduled: false,
      pendingSchedules: new Set<Promise<void>>(),
    },
  );

  useEffect(() => {
    if (initialWorkout) {
      if (readOnly) return;
      // Saved-workout edits have no active draft; keep them open until explicitly saved.
      const keepEdits = (event: Event) => event.preventDefault();
      window.addEventListener(BEFORE_APP_REFRESH_EVENT, keepEdits);
      return () => window.removeEventListener(BEFORE_APP_REFRESH_EVENT, keepEdits);
    }
    let lastActivityWriteAt = 0;
    const persistDraft = () => {
      // Read synchronously: a frozen tab can wake before its storage event is delivered.
      if (savingRef.current || !isCurrentDraft()) return false;
      const draft: ActiveWorkoutDraft = {
        version: 1,
        clientSessionId,
        startedAt,
        ...(resumedWorkoutId && {
          resumingWorkoutId: resumedWorkoutId,
          resumingWorkoutRevision: baseRevision,
          previousDurationMinutes,
        }),
        updatedAt: Date.now(),
        lastActiveAt: lastActiveAtRef.current,
        inactiveFinishAt: inactiveFinishAtRef.current,
        durationOverrideMinutes,
        pausedMs: pause.pausedMs,
        ...(pause.adjustedMs !== undefined && { adjustedMs: pause.adjustedMs }),
        pausedAt: pause.pausedAt,
        name,
        workoutDate,
        category,
        workoutTypeId: customTypeId,
        workoutTypeExplicit,
        skipHighRepWarning,
        notes,
        movements: movements.map((movement) => ({
          key: movement.key,
          exerciseId: movement.exercise.id,
          exercise: storedExercise(movement.exercise),
          notes: movement.notes,
          machinePhotoIds: movement.machinePhotoIds,
          machineSettings: movement.machineSettings,
          supersetKey: movement.supersetKey,
          isComplete: movement.isComplete,
          ...(movement.repRange && { repRange: movement.repRange }),
          ...(movement.cardioMetrics && { cardioMetrics: movement.cardioMetrics }),
          sets: movement.sets,
        })),
      };
      prepareWorkoutAutoSave(
        draft,
        workoutAutoSaveMinutes() === null ? null : autoSaveWorkoutRef.current(),
      );
      const persisted = writeActiveWorkoutDraft(draft);
      if (persisted) draftPersistedRef.current = true;
      return persisted;
    };
    const recordActivity = (event: Event) => {
      if (document.visibilityState !== 'visible' || window.location.hash !== '#log') return;
      if (
        event.target instanceof Element &&
        !event.target.closest('.logger-screen, .tt-partner-view, dialog')
      )
        return;
      if (savingRef.current || !isCurrentDraft()) return;
      const now = Date.now();
      if (now >= inactiveFinishAtRef.current) {
        if (hasLoggedSetRef.current) {
          setInactivePromptOpen(true);
          return;
        }
        // Nothing is logged yet, so returning to the workout simply continues it.
        inactiveFinishAtRef.current = inactiveWorkoutFinishAt(startedAt, now);
      } else {
        inactiveFinishAtRef.current = extendInactiveWorkoutFinishAt(
          inactiveFinishAtRef.current,
          now,
        );
      }
      lastActiveAtRef.current = now;
      if (now - lastActivityWriteAt >= 15_000) {
        lastActivityWriteAt = now;
        persistDraft();
      }
    };
    const persistWhenHidden = () => {
      if (document.visibilityState === 'hidden') {
        persistDraft();
      }
    };
    if (storedRemotely.current !== movements) persistDraft();
    storedRemotely.current = null;
    persistDraftRef.current = persistDraft;
    const persistBeforeRefresh = (event: Event) => {
      if (savingRef.current || !persistDraft()) event.preventDefault();
    };
    window.addEventListener(BEFORE_APP_REFRESH_EVENT, persistBeforeRefresh);
    window.addEventListener('pagehide', persistDraft);
    window.addEventListener('pointerdown', recordActivity, { capture: true, passive: true });
    window.addEventListener('keydown', recordActivity, true);
    window.addEventListener('scroll', recordActivity, { capture: true, passive: true });
    document.addEventListener('visibilitychange', persistWhenHidden);
    return () => {
      window.removeEventListener(BEFORE_APP_REFRESH_EVENT, persistBeforeRefresh);
      window.removeEventListener('pagehide', persistDraft);
      window.removeEventListener('pointerdown', recordActivity, true);
      window.removeEventListener('keydown', recordActivity, true);
      window.removeEventListener('scroll', recordActivity, true);
      document.removeEventListener('visibilitychange', persistWhenHidden);
    };
  }, [
    category,
    customTypeId,
    workoutTypeExplicit,
    skipHighRepWarning,
    initialWorkout,
    readOnly,
    movements,
    name,
    notes,
    previousDurationMinutes,
    baseRevision,
    resumedWorkoutId,
    startedAt,
    workoutDate,
    durationOverrideMinutes,
    pause,
    clientSessionId,
    isCurrentDraft,
  ]);

  useEffect(() => {
    if (!pushNotificationsSupported()) return;
    let active = true;
    const syncPushState = () => {
      void existingPhonePushSubscription()
        .then((subscription) => {
          if (!active) return;
          if (!subscription) {
            restNotificationEndpointRef.current = null;
            return;
          }
          restNotificationEndpointRef.current = subscription.endpoint;
          const timer = activeRestTimerRef.current;
          if (timer && timer.pausedLeft === null)
            scheduleRestTimerPush(timer, subscription.endpoint);
        })
        .catch(() => undefined);
    };
    syncPushState();
    window.addEventListener(PHONE_PUSH_PREFERENCE_EVENT, syncPushState);
    return () => {
      active = false;
      window.removeEventListener(PHONE_PUSH_PREFERENCE_EVENT, syncPushState);
    };
  }, []);

  useEffect(() => {
    if (restLeft <= 0) return;
    const tick = () => {
      const active = activeRestTimerRef.current;
      if (!active || active.pausedLeft !== null) return;
      const next = restSecondsLeft(active.endsAt);
      if (next > 0) return;
      setRestLeft(0);
      setRestEndsAt(null);
      activeRestTimerRef.current = null;
      setRestHidden(false);
      onRestTimerChange?.(null);
      // The pill also waits for a return to the app after a background alert.
      setRestDone({ endedAt: active.endsAt, movementKey: restMovementKeyRef.current });
      if (document.visibilityState !== 'visible' && !active.serverScheduled)
        void showRestTimerNotification().catch(() => undefined);
    };
    const interval = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [restLeft, onRestTimerChange]);

  // A restored rest shows on the tab bar too.
  useEffect(() => {
    const timer = activeRestTimerRef.current;
    if (timer && timer.pausedLeft === null) onRestTimerChange?.(timer.endsAt);
    // Only the rest restored when the workout opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the rest beside the draft, so a reload restores it; unchanged rests are not rewritten.
  const storedRestRef = useRef('');
  useEffect(() => {
    if (initialWorkout) return;
    const timer = activeRestTimerRef.current;
    const value =
      timer || restDone
        ? {
            sessionId: clientSessionId,
            startedAt,
            movementKey: restMovementKeyRef.current,
            totalSeconds: restTotal,
            timer: timer && { id: timer.id, endsAt: timer.endsAt, pausedLeft: timer.pausedLeft },
            doneAt: timer ? null : (restDone?.endedAt ?? null),
          }
        : null;
    const serialized = JSON.stringify(value);
    if (serialized === storedRestRef.current) return;
    storedRestRef.current = serialized;
    writeStoredRestTimer(value);
  }, [clientSessionId, startedAt, initialWorkout, restLeft, restTotal, restDone, pause]);

  const [undoDeletion, setUndoDeletion] = useState<{
    kind: 'set' | 'rest';
    movementKey: string;
    set: DraftSet;
    index: number;
  } | null>(null);

  /** A brief popup explaining why an action didn't happen; each one restarts the countdown. */
  const [loggerNotice, setLoggerNotice] = useState<{ id: number; message: string } | null>(null);
  const showLoggerNotice = (message: string) =>
    setLoggerNotice((current) => ({ id: (current?.id ?? 0) + 1, message }));

  // Older history only precedes workouts inside the window it was condensed for. An earlier
  // date (editing an older loaded workout) compares with the loaded workouts alone.
  const olderHistory =
    historyBaselines && workoutDate >= historyBaselines.before ? historyBaselines.byExercise : null;
  const machineFactors = useMemo(() => machineFactorsOf(exercises), [exercises]);
  const prBadges = useMemo(
    () =>
      calculateScopedDraftPrs(
        movements,
        historicalWorkouts,
        initialWorkout?.id ?? resumedWorkoutId,
        workoutDate,
        olderHistory,
        trainingBlocks.blocks,
        measurements,
        trainingBlocks.fresh_starts,
        machineFactors,
      ),
    [
      movements,
      historicalWorkouts,
      initialWorkout?.id,
      resumedWorkoutId,
      workoutDate,
      olderHistory,
      trainingBlocks.blocks,
      trainingBlocks.fresh_starts,
      measurements,
      machineFactors,
    ],
  );
  const [prDetailFor, setPrDetailFor] = useState<{ movementKey: string; setKey: string } | null>(
    null,
  );
  const prDetail = prDetailFor
    ? draftPrDetail(
        movements,
        historicalWorkouts,
        initialWorkout?.id ?? resumedWorkoutId,
        workoutDate,
        olderHistory,
        trainingBlocks.blocks,
        measurements,
        trainingBlocks.fresh_starts,
        prDetailFor.movementKey,
        prDetailFor.setKey,
        weightUnit,
        machineFactors,
      )
    : null;
  const [prConfettiBurst, setPrConfettiBurst] = useState(0);
  const [prToastEntries, setPrToastEntries] = useState<PrToastEntry[]>([]);
  const [prToastId, setPrToastId] = useState(0);
  const prCelebrationsRef = useRef(initialPrCelebrations(movements, prBadges));
  const closePrToast = useCallback(() => setPrToastEntries([]), []);

  useEffect(() => {
    const { entries, next } = newPrCelebrations(
      movements,
      prBadges,
      prCelebrationsRef.current,
      (recorded) => bodyweightOn(measurements, workoutDate, recorded),
    );
    prCelebrationsRef.current = next;
    if (entries.length) {
      setPrConfettiBurst((current) => current + 1);
      setPrToastId((current) => current + 1);
      setPrToastEntries(entries);
    }
  }, [movements, prBadges, measurements, workoutDate]);
  const recentExerciseIds = useMemo(() => {
    const seen = new Set<string>();
    const recent: string[] = [];
    historicalWorkouts.forEach((workout) => {
      workout.movements.forEach((movement) => {
        if (!seen.has(movement.exercise.id)) {
          seen.add(movement.exercise.id);
          recent.push(movement.exercise.id);
        }
      });
    });
    return recent;
  }, [historicalWorkouts]);
  const lastDoneDates = useMemo(
    () =>
      exerciseLastDoneDates(
        historicalWorkouts,
        historyBaselines?.byExercise ?? null,
        initialWorkout?.id ?? resumedWorkoutId,
      ),
    [historicalWorkouts, historyBaselines, initialWorkout?.id, resumedWorkoutId],
  );

  // A start on a slow connection fills its rows from an older saved copy of the history. When the
  // newer history arrives, the rows nobody has changed follow it, like the line above them.
  const holdExercise = useStartRefill(historicalWorkouts, historyBaselines, (inHand) =>
    setMovements((current) => refillStart(current, started, templateMovements, inHand)),
  );

  /** Suggestions from the chosen machine's last session, else the exercise's last session. */
  function suggestedSetsForExercise(exercise: Exercise, machineId?: string): DraftSet[] {
    return suggestedSetsForPickedExercise(
      historicalWorkouts,
      exercise,
      workoutDate,
      initialWorkout?.id,
      olderHistory,
      defaultRest,
      machineId,
      () => crypto.randomUUID(),
    );
  }

  function addExercises(
    selected: Exercise[],
    createSuperset = false,
    machineChoices: ExerciseMachineChoices = {},
  ) {
    animateAddedMovements();
    setMovements((current) => {
      const merged = mergeUniqueById(
        current.map((item) => item.exercise),
        selected,
      );
      const additions = merged.slice(current.length).map((exercise) => {
        const machine = machineSelection(exercise.id, machineChoices);
        return {
          key: crypto.randomUUID(),
          exercise,
          notes: '',
          ...machine,
          supersetKey: null,
          isComplete: false,
          sets: suggestedSetsForExercise(exercise, machine.machinePhotoIds[0]),
        };
      });
      const nextMovements = [...current, ...additions];
      return createSuperset && additions.length >= 2
        ? applySupersetSelection(
            nextMovements,
            additions[0].key,
            additions.slice(1).map((item) => item.key),
            crypto.randomUUID(),
          )
        : nextMovements;
    });
    if (
      replacesRemovedExercise(
        recentRemoval.current,
        selected.length,
        savedWorkoutCount(historicalWorkouts),
        Date.now(),
      )
    )
      tips.event('replace-exercise', 'swap');
    recentRemoval.current = null;
    setPickerOpen(false);
  }

  function closeExercisePicker() {
    setPickerOpen(false);
    setSwitchingMovementKey(null);
  }

  /** The replacement takes the exercise's place and its sets, as `swapMovementExercise` says. */
  function swapExercise(
    movementKey: string,
    replacement: Exercise,
    machineChoices: ExerciseMachineChoices = {},
  ) {
    const machine = machineSelection(replacement.id, machineChoices);
    const before = latestMovements.current;
    const after = swapMovementExercise(
      before,
      movementKey,
      replacement,
      suggestedSetsForExercise(replacement, machine.machinePhotoIds[0]),
      machine,
    );
    if (after === before) return;
    tips.learn('swap');
    showChangeToast(`Swapped to ${replacement.name}`, { before, after });
    setMovements(after);
  }

  function switchExercise(selected: Exercise[], machineChoices: ExerciseMachineChoices = {}) {
    const replacement = selected[0];
    if (!switchingMovementKey || !replacement) return;
    swapExercise(switchingMovementKey, replacement, machineChoices);
    closeExercisePicker();
  }

  /**
   * After an Undo, whose button goes with its toast: focus moves to what came back, or to the
   * button that opens the minimised workout, which it is in.
   */
  function focusExercise(movementKey: string | undefined) {
    window.requestAnimationFrame(() =>
      focusIfLost(
        screenVisible
          ? [...(movementStackRef.current?.querySelectorAll<HTMLElement>('[data-flip-key]') ?? [])]
              .find((card) => card.dataset.flipKey === movementKey)
              ?.querySelector('.movement-overflow > summary')
          : document.querySelector('.app-tab-start'),
      ),
    );
  }

  function undoChange() {
    const change = changeToast?.change;
    if (!change) return;
    recentRemoval.current = null;
    setMovements((current) => undoMovementChange(current, change));
    setChangeToast(null);
    focusExercise(change.before.find((movement) => !change.after.includes(movement))?.key);
  }

  function moveSet(movementKey: string, fromIndex: number, toIndex: number) {
    tips.learn('reorder');
    setMovements((current) =>
      current.map((movement) =>
        movement.key === movementKey
          ? { ...movement, sets: moveItem(movement.sets, fromIndex, toIndex) }
          : movement,
      ),
    );
  }

  function deleteSet(movement: DraftMovement, index: number) {
    if (movement.sets.length === 1) {
      showLoggerNotice('An exercise needs at least one set. Remove the exercise instead.');
      return;
    }
    recentRemoval.current = { kind: 'set', key: movement.key, at: Date.now() };
    const deleted = movement.sets[index];
    setMovements((current) =>
      current.map((item) =>
        item.key === movement.key
          ? { ...item, sets: item.sets.filter((_, setIndex) => setIndex !== index) }
          : item,
      ),
    );
    setUndoDeletion({ kind: 'set', movementKey: movement.key, set: deleted, index });
  }

  function removeRestTime(movement: DraftMovement, item: DraftSet) {
    if (!item.rest_seconds) return;
    updateSet(movement.key, item.key, { rest_seconds: null });
  }

  function undoLastDeletion() {
    if (!undoDeletion) return;
    recentRemoval.current = null;
    setMovements((current) =>
      current.map((movement) => {
        if (movement.key !== undoDeletion.movementKey) return movement;
        if (undoDeletion.kind === 'rest') {
          return {
            ...movement,
            sets: movement.sets.map((item) =>
              item.key === undoDeletion.set.key
                ? { ...item, rest_seconds: undoDeletion.set.rest_seconds }
                : item,
            ),
          };
        }
        const sets = [...movement.sets];
        sets.splice(undoDeletion.index, 0, undoDeletion.set);
        return {
          ...movement,
          isComplete: movement.isComplete && sets.every((set) => set.completed),
          sets,
        };
      }),
    );
    setUndoDeletion(null);
    focusExercise(undoDeletion.movementKey);
  }

  function openSupersetPicker(movementKey: string) {
    setError(null);
    setSupersetPickerKey(movementKey);
  }

  function closeSupersetPicker() {
    setSupersetPickerKey(null);
  }

  function saveSuperset(movementKey: string, partnerKeys: string[]) {
    setMovements((items) => {
      const grouped = applySupersetSelection(items, movementKey, partnerKeys, crypto.randomUUID());
      const groupKey = grouped.find((item) => item.key === movementKey)?.supersetKey;
      return groupKey ? keepSupersetTogether(grouped, groupKey) : grouped;
    });
    closeSupersetPicker();
  }

  function removeSuperset(movementKey: string) {
    setMovements((items) => clearSuperset(items, movementKey));
    closeSupersetPicker();
  }

  function scheduleRestTimerPush(
    timer: NonNullable<typeof activeRestTimerRef.current>,
    endpoint: string,
  ) {
    const delaySeconds = Math.max(1, Math.ceil((timer.endsAt - Date.now()) / 1000));
    timer.serverScheduled = false;
    const request = api
      .scheduleRestTimerNotification({
        endpoint,
        timer_id: timer.id,
        delay_seconds: delaySeconds,
      })
      .then(() => {
        if (activeRestTimerRef.current?.id === timer.id) timer.serverScheduled = true;
      })
      .catch(() => {
        if (activeRestTimerRef.current?.id === timer.id) timer.serverScheduled = false;
      });
    timer.pendingSchedules.add(request);
  }

  function startRestTimer(seconds: number) {
    if (!restTimerEnabled || !timersRun) return;
    const timer = {
      id: crypto.randomUUID(),
      endsAt: Date.now() + seconds * 1000,
      pausedLeft: null,
      serverScheduled: false,
      pendingSchedules: new Set<Promise<void>>(),
    };
    activeRestTimerRef.current = timer;
    setRestDone(null);
    setRestLeft(seconds);
    setRestEndsAt(timer.endsAt);
    setRestTotal(seconds);
    setRestHidden(false);
    onRestTimerChange?.(timer.endsAt);
    const endpoint = restNotificationEndpointRef.current;
    if (endpoint) scheduleRestTimerPush(timer, endpoint);
  }

  /** Adds or takes off rest; taking off all of it ends the rest. */
  function adjustRestTimer(deltaSeconds: number) {
    const timer = activeRestTimerRef.current;
    if (!timer) return;
    const left = (timer.pausedLeft ?? restSecondsLeft(timer.endsAt)) + deltaSeconds;
    if (left <= 0) {
      cancelRestTimer();
      return;
    }
    if (timer.pausedLeft !== null) {
      // A paused rest keeps waiting; the change applies when the workout resumes.
      timer.pausedLeft = left;
      setRestLeft(left);
      setRestTotal((total) => Math.max(left, total));
      return;
    }
    timer.endsAt = Date.now() + left * 1000;
    setRestLeft(left);
    setRestEndsAt(timer.endsAt);
    // The rest's full length stays put, so the pill's fill moves by the whole 30 seconds.
    setRestTotal((total) => Math.max(left, total));
    onRestTimerChange?.(timer.endsAt);
    // Scheduling again replaces this device's pending "Rest complete" notification.
    const endpoint = restNotificationEndpointRef.current;
    if (endpoint) scheduleRestTimerPush(timer, endpoint);
  }

  /** Stops this device's scheduled "Rest complete" alert for `timer`. */
  const cancelRestTimerPush = useCallback(
    (timer: NonNullable<typeof activeRestTimerRef.current>) => {
      timer.serverScheduled = false;
      const endpoint = restNotificationEndpointRef.current;
      if (!endpoint) return;
      const cancelServerTimer = () =>
        api.cancelRestTimerNotification({ endpoint, timer_id: timer.id });
      void cancelRestTimerPushSchedule(cancelServerTimer, timer.pendingSchedules);
    },
    [],
  );

  const cancelRestTimer = useCallback(() => {
    const timer = activeRestTimerRef.current;
    activeRestTimerRef.current = null;
    setRestLeft(0);
    setRestEndsAt(null);
    setRestHidden(false);
    setRestDone(null);
    onRestTimerChange?.(null);
    void dismissRestTimerNotifications().catch(() => undefined);
    if (timer) cancelRestTimerPush(timer);
  }, [onRestTimerChange, cancelRestTimerPush]);

  /** Pausing freezes the workout time and any rest together; the rest alert waits too. */
  function pauseWorkoutTimers() {
    setPause((current) => pauseWorkout(current));
    const timer = activeRestTimerRef.current;
    if (!timer || timer.pausedLeft !== null) return;
    const left = restSecondsLeft(timer.endsAt);
    if (left <= 0) return;
    timer.pausedLeft = left;
    setRestLeft(left);
    setRestEndsAt(null);
    onRestTimerChange?.(null);
    cancelRestTimerPush(timer);
  }

  function resumeWorkoutTimers() {
    setPause((current) => resumeWorkout(current));
    const timer = activeRestTimerRef.current;
    if (!timer || timer.pausedLeft === null) return;
    timer.endsAt = Date.now() + timer.pausedLeft * 1000;
    timer.pausedLeft = null;
    setRestLeft(restSecondsLeft(timer.endsAt));
    setRestEndsAt(timer.endsAt);
    onRestTimerChange?.(timer.endsAt);
    const endpoint = restNotificationEndpointRef.current;
    if (endpoint) scheduleRestTimerPush(timer, endpoint);
  }

  function toggleWorkoutPause() {
    if (pause.pausedAt === null) pauseWorkoutTimers();
    else resumeWorkoutTimers();
  }

  useEffect(() => {
    if (restTimerEnabled && timersRun) return;
    cancelRestTimer();
  }, [restTimerEnabled, timersRun, cancelRestTimer]);

  // A closed workout leaves no rest countdown on the tab bar.
  useEffect(() => () => onRestTimerChange?.(null), [onRestTimerChange]);

  const musclePreferences = useTrainingPreferences().preferences;
  const muscleSetGoal = musclePreferences?.weekly_muscle_set_goal ?? 10;
  const muscleGoals = musclePreferences?.weekly_muscle_set_goals;
  const [weeklySetsUpdate, setWeeklySetsUpdate] = useState<WeeklySetsUpdate | null>(null);
  const weeklySetsUpdateId = useRef(0);
  // Sets added with Add set in this session: ticking one never folds its exercise away.
  const addedSetKeys = useRef(new Set<string>());

  function completeExercise(movement: DraftMovement, isComplete: boolean) {
    const sets = isComplete
      ? completeRemainingSets(movement.exercise.kind, movement.sets)
      : movement.sets;
    if (isComplete && hasUnassignedMachineSets(movement.machinePhotoIds, sets)) {
      setMachineAssignmentError(movement.exercise.name);
      return;
    }
    const gains = initialWorkout
      ? null
      : shelfAfterExerciseComplete(movement, sets, weeklySets, workoutDate, localDate());
    if (gains) setWeeklySetsUpdate({ id: ++weeklySetsUpdateId.current, gains });
    setMovements((current) =>
      current.map((item) =>
        item.key === movement.key
          ? { ...item, isComplete: isComplete && sets.every((set) => set.completed), sets }
          : item,
      ),
    );
  }

  function updateSet(movementKey: string, setKey: string, update: Partial<DraftSet>) {
    const movement = movements.find((item) => item.key === movementKey);
    const currentSet = movement?.sets.find((item) => item.key === setKey);
    if (movement && currentSet?.rest_seconds && update.rest_seconds === null) {
      setUndoDeletion({
        kind: 'rest',
        movementKey,
        set: currentSet,
        index: movement.sets.findIndex((item) => item.key === setKey),
      });
    }
    const { restSeconds, loggingSet, finishesExercise, correctingLoggedSet } = setUpdateEffects(
      movement,
      setKey,
      update,
      Boolean(initialWorkout),
    );
    // In a superset or tri-set, go straight to the next exercise and rest after the round.
    const nextInRound =
      loggingSet && movement?.supersetKey
        ? nextInSupersetRound(
            movements.map((item) =>
              item.key === movementKey
                ? {
                    ...item,
                    sets: item.sets.map((set) =>
                      set.key === setKey ? { ...set, completed: true } : set,
                    ),
                  }
                : item,
            ),
            movementKey,
          )
        : null;
    if (loggingSet && !initialWorkout) tips.event('set-completed');
    if (
      loggingSet &&
      !initialWorkout &&
      movement?.exercise.kind !== 'cardio' &&
      setKindOf({ ...currentSet, ...update }) === 'warmup'
    )
      tips.event('warmup-logged', 'setType');
    if (
      currentSet &&
      setKindOf(currentSet) === 'warmup' &&
      ('set_type' in update || 'warmup' in update) &&
      setKindOf({ ...currentSet, ...update }) !== 'warmup'
    )
      tips.learn('setType');
    if (loggingSet && movement?.exercise.kind === 'cardio')
      tips.event('manual-cardio', 'cardio', 2);
    if (loggingSet && workoutPaused) resumeWorkoutTimers();
    // Ticking the last open set finishes the exercise: a planned exercise folds away and its
    // weekly totals show for all of its sets. A set added by hand keeps the card open.
    const shelf = shelfAfterSetUpdate(
      movement,
      setKey,
      update,
      { loggingSet: loggingSet && !initialWorkout, finishesExercise },
      weeklySets,
      workoutDate,
      localDate(),
    );
    if (shelf === 'hide') setWeeklySetsUpdate(null);
    else if (shelf) setWeeklySetsUpdate({ id: ++weeklySetsUpdateId.current, gains: shelf });
    // Correcting the weight or reps of a logged set also moves the untouched suggestion after it.
    setMovements((current) =>
      current.map((movement) =>
        movement.key === movementKey
          ? movementAfterSetUpdate(movement, setKey, update, {
              finishesExercise,
              suggestNext: loggingSet || correctingLoggedSet,
              addedByHand: addedSetKeys.current.has(setKey),
              workoutBodyweight,
            })
          : movement,
      ),
    );
    if (loggingSet) setRestDone(null);
    if (restSeconds !== null && !nextInRound) {
      restMovementKeyRef.current = movement?.supersetKey
        ? (movements.find((item) => item.supersetKey === movement.supersetKey)?.key ?? movementKey)
        : movementKey;
      startRestTimer(restSeconds);
    }
    if (nextInRound && !initialWorkout) {
      window.requestAnimationFrame(() =>
        [...(movementStackRef.current?.querySelectorAll<HTMLElement>('[data-flip-key]') ?? [])]
          .find((card) => card.dataset.flipKey === nextInRound.key)
          ?.scrollIntoView?.({ block: 'nearest', behavior: motionReduced() ? 'auto' : 'smooth' }),
      );
    }
  }

  const warmupOnlyMovements: WarmupOnlyMovement[] = warmupOnly(movements).map((movement) => ({
    key: movement.key,
    name: movement.exercise.name,
    iconUrl: exerciseIconFor(movement.exercise),
    sets: movement.sets,
  }));

  const setCounts = workoutSetCounts(movements);
  // Only entered sets left unticked need a decision at Finish.
  const untickedSetCount =
    setCounts.working.unticked + setCounts.warmups.unticked + setCounts.cardio.unticked;
  const finishSummary = finishQuestion(setCounts);

  function toggleSet(movement: DraftMovement, item: DraftSet) {
    updateSet(movement.key, item.key, { completed: !item.completed });
  }

  /** Adds a set at `position` (the end by default), copying the set above it, or set 1 at the start. */
  function addSet(movement: DraftMovement, position?: number) {
    if (readdsRemovedSet(recentRemoval.current, movement.key, Date.now()))
      tips.event('re-add-set', 'reorder');
    recentRemoval.current = null;
    setMovements((current) =>
      current.map((item) => {
        if (item.key !== movement.key) return item;
        const key = crypto.randomUUID();
        markSetAdded(key);
        addedSetKeys.current.add(key);
        return movementWithAddedSet(item, defaultRest, key, position);
      }),
    );
  }

  function removeExercise(movement: DraftMovement) {
    const before = latestMovements.current;
    // Gone already, by a second tap or on another phone: the first Undo stands.
    if (!before.some((item) => item.key === movement.key)) return;
    const after = removeMovement(before, movement.key);
    recentRemoval.current = { kind: 'exercise', key: movement.key, at: Date.now() };
    showChangeToast(
      movementRemovedMessage(movement.exercise.name),
      { before, after },
      // A whole exercise and its sets are hard to redo.
      'important',
    );
    setMovements(after);
    setRemovingMovementKey(null);
  }

  function openExercisePicker() {
    setSwitchingMovementKey(null);
    setPickerOpen(true);
  }

  /** What the finish check and the saved workout are built from. */
  function finishState(): WorkoutFinishState {
    return {
      movements,
      name,
      category,
      customTypeId,
      workoutTypeExplicit,
      selectedType,
      typeOptions,
      types: workoutTypes.types,
      typesLoading: workoutTypes.loading,
      editing: Boolean(initialWorkout),
      resumedWorkoutId,
      startedAt,
      previousDurationMinutes,
      durationOverrideMinutes,
      pause,
      editedDurationMinutes,
      startTime,
      endTime,
      clientSessionId,
      baseRevision,
      workoutDate,
      notes,
    };
  }

  /** Checks whether the workout can be saved now, without saving it. */
  function checkFinish(inactiveEndAt?: number) {
    return checkWorkoutFinish(finishState(), inactiveEndAt);
  }

  /** Opens the finish confirmation, explaining there what must change before it can save. */
  function openFinishConfirmation() {
    if (showUnreadableTime(movementStackRef.current)) return;
    const check = checkFinish();
    if (check.kind === 'machines') {
      setMachineAssignmentError(check.exercise);
      return;
    }
    if (check.kind === 'ready' && warmupOnlyMovements.length) {
      // The warm-up reminder doubles as the finish confirmation.
      setWarmupReviewOpen(true);
      return;
    }
    // With every entered set ticked there is nothing to decide: finish, with Undo on Home.
    if (check.kind === 'ready' && untickedSetCount === 0) {
      void finishWorkout();
      return;
    }
    setFinishBlocker(check.kind === 'blocked' ? check.message : null);
    setFinishConfirmationOpen(true);
  }

  function confirmFinish() {
    const check = checkFinish();
    if (check.kind === 'blocked') {
      setFinishBlocker(check.message);
      return;
    }
    setFinishConfirmationOpen(false);
    void finishWorkout();
  }

  /** Resolves true once the workout is handed over for saving. */
  async function finishWorkout(inactiveEndAt?: number): Promise<boolean> {
    if (savingRef.current || preparingFinishRef.current) return false;
    // A workout left behind ends with the times it has; nobody is there to correct one.
    if (inactiveEndAt === undefined && showUnreadableTime(movementStackRef.current)) return false;
    if (!initialWorkout && !isCurrentDraft()) return false;
    let sharedFields: Partial<WorkoutInput> = {};
    if (!initialWorkout) {
      preparingFinishRef.current = true;
      try {
        persistDraftRef.current();
        sharedFields = await sharedWorkoutFinishFields();
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : 'Could not sync this workout.');
        return false;
      } finally {
        preparingFinishRef.current = false;
      }
    }
    const check = checkFinish(inactiveEndAt);
    if (check.kind === 'machines') {
      setMachineAssignmentError(check.exercise);
      return false;
    }
    if (check.kind === 'blocked') {
      setError(check.message);
      return false;
    }
    const opener = document.activeElement;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      cancelRestTimer();
      const payload = { ...sharedFields, ...finishedWorkoutInput(check) };
      await (initialWorkout ? onSave(payload) : onSave(payload, describeFinish));
      return true;
    } catch (saveError) {
      savingRef.current = false;
      if (saveError instanceof WorkoutEditKeptOpen) {
        // Save was off while the question was up, so focus could not go back to it by itself.
        flushSync(() => setSaving(false));
        if (opener instanceof HTMLButtonElement) opener.focus({ preventScroll: true });
        return false;
      }
      setError(saveError instanceof Error ? saveError.message : 'Could not save the workout.');
      setSaving(false);
      return false;
    }
  }

  const finishWorkoutRef = useRef(finishWorkout);
  finishWorkoutRef.current = finishWorkout;

  /** Turns the warm-ups named in the finish reminder into working sets, then finishes. */
  function finishAsWorkingSets() {
    // Rendered first, so the save, and the draft kept if it fails, hold the working sets.
    flushSync(() => {
      setWarmupReviewOpen(false);
      setMovements(countWarmupsAsWorking);
    });
    void finishWorkoutRef.current();
  }

  /** The workout a ready check saves, without the shared-draft fields added when finishing. */
  function finishedWorkoutInput(check: Extract<WorkoutFinishCheck, { kind: 'ready' }>) {
    return finishedWorkoutInputRule(finishState(), check);
  }
  /** A workout left running ends at its last activity, not at the cutoff that noticed it. */
  const inactiveEndAt = () =>
    inactiveWorkoutEndAt(startedAt, lastActiveAtRef.current, inactiveFinishAtRef.current);
  // What Save in the inactive-workout prompt would save, prepared with each draft revision so
  // auto-save can save it on the server after the app is closed.
  autoSaveWorkoutRef.current = () => {
    if (initialWorkout) return null;
    const check = checkFinish(inactiveEndAt());
    return check.kind === 'ready' ? finishedWorkoutInput(check) : null;
  };

  /** What this workout achieved, from the sets and the history its PR badges compare. */
  const describeFinish: DescribeFinish = ({
    summary,
    workouts,
    history,
    olderBefore,
    borders,
    today,
  }) => ({
    greeting: finishGreeting({
      history,
      workouts,
      workoutDate,
      today,
      resumed: resumedWorkoutId !== null,
    }),
    lifts: finishLifts({
      movements,
      workouts,
      resumedWorkoutId,
      workoutDate,
      olderHistory,
      unknownBefore: olderHistory ? null : olderBefore,
      blocks: trainingBlocks.blocks,
      measurements,
      freshStarts: trainingBlocks.fresh_starts,
      factors: machineFactors,
    }),
    tip: finishTip(summary, exercises, splitRoutine.current),
    reward: borders && finishReward(summary, borders, workouts, today),
  });

  const loggedSetCount = initialWorkout ? 0 : loggedSetCountRule(movements);
  hasLoggedSetRef.current = loggedSetCount > 0;

  useEffect(() => {
    // A changed auto-save time moves the cutoff of the workout in progress too.
    if (autoSaveMinutesRef.current === autoSaveMinutes) return;
    autoSaveMinutesRef.current = autoSaveMinutes;
    if (initialWorkout) return;
    inactiveFinishAtRef.current = inactiveWorkoutFinishAt(startedAt, lastActiveAtRef.current);
    persistDraftRef.current();
  }, [autoSaveMinutes, initialWorkout, startedAt]);

  function continueInactiveWorkout() {
    const now = Date.now();
    lastActiveAtRef.current = now;
    inactiveFinishAtRef.current = inactiveWorkoutFinishAt(startedAt, now);
    persistDraftRef.current();
    setInactivePromptOpen(false);
  }

  useEffect(() => {
    if (initialWorkout) return;
    const checkForInactiveWorkout = () => {
      if (!hasLoggedSetRef.current || savingRef.current) return;
      if (Date.now() >= inactiveFinishAtRef.current) setInactivePromptOpen(true);
    };
    checkForInactiveWorkout();
    const interval = window.setInterval(checkForInactiveWorkout, 30_000);
    window.addEventListener('focus', checkForInactiveWorkout);
    window.addEventListener('online', checkForInactiveWorkout);
    document.addEventListener('visibilitychange', checkForInactiveWorkout);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', checkForInactiveWorkout);
      window.removeEventListener('online', checkForInactiveWorkout);
      document.removeEventListener('visibilitychange', checkForInactiveWorkout);
    };
  }, [initialWorkout, movements, startedAt]);

  const editedDurationHours = Math.floor(editedDurationMinutes / 60);
  const editedDurationRemainder = editedDurationMinutes % 60;
  const overrideDurationHours =
    durationOverrideMinutes === null ? '' : Math.floor(durationOverrideMinutes / 60);
  const overrideDurationRemainder =
    durationOverrideMinutes === null ? '' : durationOverrideMinutes % 60 || '';
  const updateDurationOverride = (hoursValue: string, minutesValue: string) => {
    if (hoursValue === '' && minutesValue === '') {
      setDurationOverrideMinutes(null);
      return;
    }
    const hours = Math.min(24, Math.max(0, Math.floor(Number(hoursValue) || 0)));
    const minutes = Math.min(59, Math.max(0, Math.floor(Number(minutesValue) || 0)));
    setDurationOverrideMinutes(Math.min(1440, Math.max(1, hours * 60 + minutes)));
  };
  const hasCompleteTimeRange = Boolean(startTime && endTime);
  const updateWorkoutTimes = (nextStart: string, nextEnd: string) => {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    const duration = workoutDurationMinutes(nextStart, nextEnd);
    if (duration !== null) changeEditedDuration(duration);
  };
  const cardioFigures = initialWorkout && isCardioOnly(movements) ? cardioTotals(movements) : null;
  const loggedLaterMinutes = durationOverrideMinutes ?? (previousDurationMinutes || null);
  const liveClock = useMemo<LiveWorkoutClock | undefined>(
    () =>
      initialWorkout || loggedLater
        ? undefined
        : {
            startedAt,
            pause,
            previousDurationMinutes,
            durationOverrideMinutes,
          },
    [
      initialWorkout,
      loggedLater,
      startedAt,
      pause,
      previousDurationMinutes,
      durationOverrideMinutes,
    ],
  );
  const priorHistoricalWorkouts = useMemo(
    () => historicalWorkouts.filter((workout) => workout.workout_date <= workoutDate),
    [historicalWorkouts, workoutDate],
  );
  const openNameEditor = () => {
    setNameDraft(name);
    setNameEditorOpen(true);
  };

  const liveIdentity = liveWorkoutIdentity(finishState());

  const supersetLabel = (groupKey: string | null) => {
    if (!groupKey) return null;
    const names = movements
      .filter((item) => item.supersetKey === groupKey)
      .map((item) => item.exercise.name);
    return `${supersetGroupName(names.length)} · ${names.join(' + ')}`;
  };

  useEffect(() => {
    if (initialWorkout) return;
    onLiveSummaryChange({
      name: liveIdentity.name,
      loggedSets: setCounts.working.ticked,
      previousDurationMinutes,
      durationOverrideMinutes,
      paused: workoutPaused,
    });
  }, [
    initialWorkout,
    onLiveSummaryChange,
    liveIdentity.name,
    setCounts.working.ticked,
    previousDurationMinutes,
    durationOverrideMinutes,
    workoutPaused,
  ]);

  const revealDetails = (selector: string) => {
    setDetailsOpen(true);
    window.requestAnimationFrame(() => {
      const field = detailsRef.current?.querySelector<HTMLElement>(selector);
      field?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      field?.focus({ preventScroll: true });
    });
  };

  const restActive = restTimerEnabled && restLeft > 0;
  // A live rest shows the rest pill, or the bottom-edge notch while hidden.
  const showTimerDock = !initialWorkout && restActive;
  const showRestDone = !initialWorkout && restTimerEnabled && !restActive && restDone !== null;
  const dockSpacing = showRestDone
    ? 'has-rest-notch'
    : !showTimerDock
      ? ''
      : restHidden
        ? 'has-rest-notch'
        : 'has-rest-pill';
  const restNextSet = restDone
    ? nextSetAfterRest(movements, restDone.movementKey, weightUnit)
    : null;
  // While training, toasts sit at the bottom above the rest pill or notch and the weekly sets
  // shelf, so they never cover the workout's header, timer or Finish.
  const toastBottom = weeklySetsUpdate
    ? dockSpacing
      ? '9.25rem'
      : '5.75rem'
    : dockSpacing === 'has-rest-pill'
      ? '5rem'
      : dockSpacing === 'has-rest-notch'
        ? '4rem'
        : '1rem';
  const visibleInForeground = screenVisible && inForeground;
  useToastPlacement(
    visibleInForeground ? 'bottom' : 'top',
    `calc(${toastBottom} + env(safe-area-inset-bottom))`,
  );
  // The workout's toasts belong to its screen; leaving it ends them, as their countdown would.
  useEffect(() => {
    if (screenVisible) return;
    // An exercise or set just taken out can still be put back: its Undo stays, over Home.
    setChangeToast((current) => (current?.change ? current : null));
    setUndoDeletion((current) => (current?.kind === 'set' ? current : null));
    setLoggerNotice(null);
    setPrToastEntries([]);
  }, [screenVisible]);

  // The tab bar's bell rings while a finished rest waits, for as long as the workout is live.
  const finishedRestAt = showRestDone ? restDone.endedAt : null;
  useEffect(() => {
    onRestDoneChange?.(finishedRestAt);
  }, [finishedRestAt, onRestDoneChange]);
  useEffect(() => () => onRestDoneChange?.(null), [onRestDoneChange]);

  // Tapping the ringing bell on the tab bar opens the workout at the next set.
  const handledRestGoRequest = useRef(restGoRequest);
  useEffect(() => {
    if (restGoRequest === handledRestGoRequest.current) return;
    handledRestGoRequest.current = restGoRequest;
    goToRestNextSet();
    // Only a new request from the bell; the function changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restGoRequest]);

  /** Opens the workout if it is minimised and brings the set after the finished rest into view. */
  function goToRestNextSet() {
    setRestDone(null);
    if (!screenVisible) onShow();
    if (!restNextSet) return;
    const { setKey, movementKey } = restNextSet;
    // Wait for a minimised workout to show before scrolling within it.
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        const stack = movementStackRef.current;
        const find = (selector: string, matches: (element: HTMLElement) => boolean) =>
          [...(stack?.querySelectorAll<HTMLElement>(selector) ?? [])].find(matches);
        const target =
          find('[data-set-key]', (row) => row.dataset.setKey === setKey) ??
          find('[data-flip-key]', (card) => card.dataset.flipKey === movementKey);
        target?.scrollIntoView?.({
          block: 'center',
          behavior: motionReduced() ? 'auto' : 'smooth',
        });
      }),
    );
  }

  const lastTick = useRef<Tap | null>(null);
  /** Keys and screen readers send a click without a tap count, and are never held back. */
  function dropSecondHalf(event: React.MouseEvent) {
    if (event.detail === 0) return;
    const tap = { at: event.timeStamp, x: event.clientX, y: event.clientY };
    if (isSecondHalf(lastTick.current, tap)) {
      event.preventDefault();
      event.stopPropagation();
    } else if (event.target instanceof Element && event.target.closest('.row-complete-button'))
      lastTick.current = tap;
  }

  // A live workout shows its type beside Workout details, so changing it takes no digging.
  const typeSelect = (
    <label className={initialWorkout ? undefined : 'workout-type-chip'}>
      {initialWorkout ? (
        'Workout type'
      ) : (
        <>
          <span className="sr-only">Workout type</span>
          <i
            className="category-dot"
            style={{ background: workoutTypeColor(selectedType, categoryColors) }}
            aria-hidden="true"
          />
        </>
      )}
      <select
        value={customTypeId ?? category}
        onChange={(event) => chooseWorkoutType(event.target.value)}
        disabled={readOnly || workoutTypes.loading}
      >
        {!typeOptions.some((type) => type.id === (customTypeId ?? category)) && (
          <option value={customTypeId ?? category} disabled>
            Choose a workout type
          </option>
        )}
        {typeOptions.map((type) => (
          <option key={type.id} value={type.id}>
            {type.name}
            {type.archived ? ' (removed)' : ''}
          </option>
        ))}
      </select>
      {!initialWorkout && <Icon name="chevron-down" />}
    </label>
  );
  const summaryFigures = (
    <div className="workout-summary-metrics" aria-label="Workout totals">
      <span>
        <small>Time</small>
        <strong>
          {liveClock ? (
            <LiveWorkoutDuration clock={liveClock} />
          ) : loggedLater ? (
            formatMinutesDuration(loggedLaterMinutes)
          ) : (
            formatSeconds(cardioFigures?.seconds ?? editedDurationMinutes * 60)
          )}
        </strong>
      </span>
      {cardioFigures ? (
        <>
          {cardioFigures.distanceKm !== null && (
            <span>
              <small>Distance</small>
              <strong>{cardioFigures.distanceKm} km</strong>
            </span>
          )}
          {cardioFigures.calories !== null && (
            <span>
              <small>Calories</small>
              <strong>{cardioFigures.calories} kcal</strong>
            </span>
          )}
        </>
      ) : (
        <>
          {workoutBodyweight !== null && (
            <span>
              <small>BW {weightUnit}</small>
              <strong>{formatWeightNumber(workoutBodyweight, weightUnit)}</strong>
            </span>
          )}
          <span>
            <small>Sets</small>
            <strong>{setCounts.working.ticked}</strong>
          </span>
          <span>
            <small>Reps</small>
            <strong>{setCounts.reps}</strong>
          </span>
        </>
      )}
    </div>
  );
  // A section rather than <details>: a closing <details> hides its content at once, so it could not
  // slide shut like the exercise cards.
  const workoutDetails = (
    <section
      ref={detailsRef}
      className={`workout-details-disclosure${detailsOpen ? '' : ' is-collapsed'}`}
    >
      <header>
        <button
          type="button"
          className="workout-details-toggle"
          aria-expanded={detailsOpen}
          aria-controls={detailsBodyId}
          onClick={() => setDetailsOpen((open) => !open)}
        >
          Workout details <Icon name="chevron-down" />
        </button>
        {!initialWorkout && typeSelect}
      </header>
      <section
        id={detailsBodyId}
        className="workout-details workout-combined-summary panel"
        aria-label="Workout summary and notes"
      >
        <div className="workout-summary-fields">
          <div className="details-row">
            <label>
              Date
              <input
                type="date"
                value={workoutDate}
                disabled={readOnly}
                onChange={(event) => setWorkoutDate(event.target.value)}
              />
            </label>
            {initialWorkout && typeSelect}
            {initialWorkout && !readOnly && (
              <fieldset
                className={`workout-duration-editor${initialWorkout ? '' : ' live-workout-duration-editor'}`}
                aria-label={initialWorkout ? undefined : 'Workout duration'}
              >
                {initialWorkout && <legend>Workout timing</legend>}
                {initialWorkout && !readOnly && (
                  <>
                    <label>
                      Start time
                      <input
                        type="time"
                        value={startTime}
                        onChange={(event) => updateWorkoutTimes(event.target.value, endTime)}
                        aria-label="Workout start time"
                      />
                    </label>
                    <label>
                      End time
                      <input
                        type="time"
                        value={endTime}
                        onChange={(event) => updateWorkoutTimes(startTime, event.target.value)}
                        aria-label="Workout end time"
                      />
                    </label>
                  </>
                )}
                <label>
                  Duration hours
                  <input
                    type="number"
                    min="0"
                    max="24"
                    inputMode="numeric"
                    disabled={Boolean(initialWorkout && hasCompleteTimeRange)}
                    value={initialWorkout ? editedDurationHours || '' : overrideDurationHours}
                    placeholder="0"
                    onChange={(event) => {
                      if (!initialWorkout) {
                        updateDurationOverride(
                          event.target.value,
                          String(overrideDurationRemainder),
                        );
                        return;
                      }
                      const hours = Number.isNaN(event.target.valueAsNumber)
                        ? 0
                        : event.target.valueAsNumber;
                      changeEditedDuration(
                        Math.min(
                          1440,
                          Math.max(0, Math.floor(hours)) * 60 + editedDurationRemainder,
                        ),
                      );
                    }}
                    aria-label="Workout duration hours"
                  />
                </label>
                <label>
                  Duration minutes
                  <input
                    type="number"
                    min="0"
                    max="59"
                    inputMode="numeric"
                    disabled={Boolean(initialWorkout && hasCompleteTimeRange)}
                    value={
                      initialWorkout ? editedDurationRemainder || '' : overrideDurationRemainder
                    }
                    placeholder="0"
                    onChange={(event) => {
                      if (!initialWorkout) {
                        updateDurationOverride(String(overrideDurationHours), event.target.value);
                        return;
                      }
                      const minutes = Number.isNaN(event.target.valueAsNumber)
                        ? 0
                        : event.target.valueAsNumber;
                      changeEditedDuration(
                        Math.min(
                          1440,
                          editedDurationHours * 60 + Math.min(59, Math.max(0, Math.floor(minutes))),
                        ),
                      );
                    }}
                    aria-label="Workout duration minutes"
                  />
                </label>
                {(!initialWorkout || hasCompleteTimeRange) && (
                  <small className="workout-timing-help">
                    {initialWorkout
                      ? `${formatWorkoutTimeRange(startTime, endTime)} · duration calculated automatically`
                      : resumedWorkoutId
                        ? `${previousDurationMinutes} min already logged. The live timer started when you resumed; the gap is excluded. Change these fields only to correct the total duration.`
                        : 'Leave both blank to use the live timer. Change them only if the timer is wrong.'}
                  </small>
                )}
              </fieldset>
            )}
          </div>
          {!(cardioFirst && cardioFigures) && summaryFigures}
          <label className="workout-notes">
            Workout notes
            <textarea
              readOnly={readOnly}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Workout notes…"
              rows={3}
            />
          </label>
        </div>
        <WorkoutNavigationArrows navigation={navigation} />
      </section>
    </section>
  );
  return (
    <section
      className={`logger-screen content-page${!initialWorkout ? ' is-live-workout' : ''} ${dockSpacing}`}
      inert={saving}
    >
      {prConfettiBurst > 0 &&
        (motionReduced() ? null : (
          <ConfettiBurst key={prConfettiBurst} onComplete={() => setPrConfettiBurst(0)} />
        ))}
      {!initialWorkout ? (
        <LiveWorkoutHeader
          name={liveIdentity.name}
          dateLabel={workoutDate < localDate() ? shortDate(workoutDate) : null}
          durationLabel={
            loggedLater && loggedLaterMinutes !== null
              ? formatMinutesDuration(loggedLaterMinutes)
              : undefined
          }
          liveClock={liveClock}
          loggedSets={setCounts.working.ticked}
          loggedCardio={setCounts.cardio.ticked}
          paused={workoutPaused}
          menuButtonRef={deleteButtonRef}
          onMinimise={onClose}
          onRename={openNameEditor}
          onAdjustTime={() => setTimeEditorOpen(true)}
          onAddNote={() => revealDetails('.workout-notes textarea')}
          workoutTypes={typeOptions.map((type) => ({
            id: type.id,
            name: type.archived ? `${type.name} (removed)` : type.name,
            color: workoutTypeColor(type, categoryColors),
          }))}
          selectedTypeId={customTypeId ?? category}
          typesLoading={workoutTypes.loading}
          onChooseType={readOnly ? undefined : chooseWorkoutType}
          onEditSplit={onEditSplit}
          splitLabel={recommendation?.split_name ? 'Edit split' : 'Set up split'}
          onTogglePause={timersRun ? toggleWorkoutPause : undefined}
          onDiscard={() => setDeleteConfirmationOpen(true)}
          discardLabel={resumedWorkoutId ? 'Discard session' : 'Discard workout'}
          saving={saving}
          onFinish={openFinishConfirmation}
          trainTogetherActive={Boolean(trainTogether && trainTogether.partners.length > 0)}
          onTrainTogether={
            trainTogether && trainTogether.partners.length === 0 ? onOpenTrainSheet : undefined
          }
          inviteSeconds={trainTogether?.inviteSeconds}
          onLeaveTrainTogether={
            trainTogether && trainTogether.partners.length > 0
              ? (onLeaveTrainSession ?? (() => void trainTogether.leave()))
              : undefined
          }
          deck={
            trainTogether &&
            trainTogether.session &&
            trainTogether.partners.length > 0 &&
            onOpenTrainSheet &&
            onLogForPartner ? (
              <TrainTogetherDeck
                session={trainTogether.session}
                partners={trainTogether.partners}
                palettes={trainPalettes}
                weightUnit={weightUnit}
                recentlyJoinedIds={trainTogether.recentlyJoinedIds}
                onLogForPartner={onLogForPartner}
                onOpenSession={onOpenTrainSheet}
              />
            ) : undefined
          }
        />
      ) : (
        <OverlayScreenHeader
          title={liveIdentity.name}
          subtitle={
            <WorkoutHeaderMeta
              durationLabel={`${readOnly ? 'View only \u00b7 ' : ''}${formatSeconds(editedDurationMinutes * 60)}`}
              paused={workoutPaused}
              onTogglePause={initialWorkout || readOnly ? undefined : toggleWorkoutPause}
            />
          }
          onBack={onClose}
          onTitleClick={readOnly ? undefined : openNameEditor}
          titleActionLabel="Edit workout name"
          actions={
            readOnly ? undefined : (
              <>
                <button
                  ref={deleteButtonRef}
                  className="overlay-header-action delete"
                  type="button"
                  onClick={() => setDeleteConfirmationOpen(true)}
                  aria-label={resumedWorkoutId ? 'Discard resumed session' : 'Delete workout'}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 7h16M9 7V4h6v3m-8 0 1 13h8l1-13M10 11v5m4-5v5" />
                  </svg>
                </button>
                <button
                  className="overlay-header-save"
                  type="button"
                  disabled={saving}
                  aria-busy={saving}
                  onClick={() => void finishWorkout()}
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </>
            )
          }
        />
      )}

      {recommendation &&
        !recommendation.is_rest_day &&
        !recommendation.needs_split_update &&
        !workoutTypes.types.find(
          (type) => type.id === (recommendation.workout_type?.id ?? recommendation.category),
        )?.archived &&
        !initialWorkout &&
        !template &&
        !startCategory &&
        movements.length === 0 && (
          <section className="workout-recommendation panel">
            <div className="recommendation-heading">
              <div>
                <p className="section-kicker">RECOMMENDED NEXT</p>
                <h2>{recommendation.session_name.replace(' workout', '')}</h2>
              </div>
              <span
                style={{
                  background:
                    recommendation.workout_type?.color ?? categoryColors[recommendation.category],
                }}
              />
            </div>
            <p>{recommendation.reason}</p>
            <div className="frequency-chips" aria-label="Seven-day muscle frequency">
              {recommendation.muscle_frequency.map((item) => (
                <span
                  className={
                    item.sessions_last_7_days < item.target_sessions
                      ? 'needs-attention'
                      : 'on-target'
                  }
                  key={item.muscle_group}
                >
                  {item.muscle_group}{' '}
                  <b>
                    {item.sessions_last_7_days}/{item.target_sessions}
                  </b>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                setCategory(recommendation.category);
                setCustomTypeId(
                  recommendation.workout_type?.is_custom ? recommendation.workout_type.id : null,
                );
                setWorkoutTypeExplicit(true);
                setName(recommendation.session_name);
              }}
            >
              Use {recommendation.session_name}
            </button>
          </section>
        )}

      {!cardioFirst && workoutDetails}

      {error && (
        <DismissibleInlineError
          message={error}
          messageRef={errorRef}
          onDismiss={() => setError(null)}
        />
      )}

      {cardioFirst && setCounts.cardio.ticked > 1 && cardioFigures && (
        <div className="cardio-session-totals">{summaryFigures}</div>
      )}
      {readOnly && initialWorkout ? (
        <BrowsedWorkoutDetails
          workout={initialWorkout}
          bodyweight={workoutBodyweight}
          categoryColor={categoryColors[initialWorkout.category]}
        />
      ) : (
        <div className="movement-stack" ref={movementStackRef} onClickCapture={dropSecondHalf}>
          {movements.map((movement, movementIndex) => (
            <MovementCard
              skipHighRepWarning={skipHighRepWarning}
              onSkipHighRepWarning={() => setSkipHighRepWarning(true)}
              key={movement.key}
              movement={movement}
              showRestTimes={showRestTimes}
              cardioFirst={cardioFirst}
              bodyweight={workoutBodyweight}
              number={movementIndex + 1}
              prBadges={prBadges.get(movement.key) ?? new Map()}
              onShowPr={(setKey) => setPrDetailFor({ movementKey: movement.key, setKey })}
              supersetLabel={supersetLabel(movement.supersetKey)}
              supersetUpNext={!initialWorkout && isSupersetUpNext(movements, movement.key)}
              paceStrip={
                !initialWorkout && trainTogether && trainTogether.partners.length > 0 ? (
                  <TrainTogetherPaceStrip
                    partners={trainTogether.partners}
                    palettes={trainPalettes}
                    myExerciseId={movement.exercise.id}
                    weightUnit={weightUnit}
                  />
                ) : undefined
              }
              history={recentExerciseHistory(
                priorHistoricalWorkouts,
                movement.exercise.id,
                initialWorkout?.id ?? resumedWorkoutId ?? undefined,
                Number.POSITIVE_INFINITY,
                olderHistory?.get(movement.exercise.id)?.latest,
                olderHistory?.get(movement.exercise.id)?.latest_working,
              )}
              onExerciseHistory={() => onExerciseHistory(movement.exercise.id)}
              onNotesChange={
                readOnly
                  ? undefined
                  : (notes) =>
                      setMovements((items) =>
                        items.map((item) =>
                          item.key === movement.key ? { ...item, notes } : item,
                        ),
                      )
              }
              onExerciseComplete={(isComplete) => completeExercise(movement, isComplete)}
              onUpdateSet={(setKey, update) => updateSet(movement.key, setKey, update)}
              onToggleSet={(item) => toggleSet(movement, item)}
              onAddSet={() => addSet(movement)}
              onInsertSet={(position) => addSet(movement, position)}
              onSwitch={() => setSwapSheetMovementKey(movement.key)}
              historyMissing={historyMissing}
              machineTipEligible={machineTipEligible(movement.exercise, historicalWorkouts)}
              onRemove={() =>
                movement.sets.some((item) => item.completed)
                  ? setRemovingMovementKey(movement.key)
                  : removeExercise(movement)
              }
              onReorder={() => setReorderFromKey(movement.key)}
              canReorder={movements.length > 1}
              onMoveSet={(fromIndex, toIndex) => moveSet(movement.key, fromIndex, toIndex)}
              onDeleteSet={(index) => deleteSet(movement, index)}
              onRemoveRestTime={(item) => removeRestTime(movement, item)}
              onSuperset={() => openSupersetPicker(movement.key)}
              onHold={(held) => holdExercise(movement.key, held)}
              onMachinePhotos={(machinePhotoIds, machineSettings, chosen) =>
                setMovements((current) =>
                  current.map((item) =>
                    item.key === movement.key
                      ? movementWithMachines(
                          item,
                          machinePhotoIds,
                          machineSettings,
                          Boolean(chosen),
                        )
                      : item,
                  ),
                )
              }
              onMachineSettings={(machineSettings) =>
                setMovements((current) =>
                  current.map((item) =>
                    item.key === movement.key ? { ...item, machineSettings } : item,
                  ),
                )
              }
              onMachineWeightsSaved={onMachineWeightsSaved}
              onSuggestedSets={(previous) =>
                setMovements((current) =>
                  current.map((item) =>
                    item.key === movement.key
                      ? {
                          ...item,
                          sets: withSuggestedSets(item.sets, previous, item.exercise.kind),
                        }
                      : item,
                  ),
                )
              }
            />
          ))}
        </div>
      )}
      {cardioFirst && workoutDetails}

      {visibleInForeground && prToastEntries.length > 0 && (
        <Toast
          id={prToastId}
          variant="celebrate"
          message={prToastEntries.map((entry) => entry.labels.join(' + ')).join(', ')}
          lines={prToastLines(prToastEntries, weightUnit)}
          dismissLabel="Dismiss personal record popup"
          onDismiss={closePrToast}
        />
      )}
      {visibleInForeground && loggerNotice && (
        <Toast
          id={loggerNotice.id}
          variant="warning"
          message={loggerNotice.message}
          dismissLabel="Dismiss notice"
          onDismiss={() => setLoggerNotice(null)}
        />
      )}
      {inForeground && changeToast && (
        <Toast
          id={changeToast.id}
          message={changeToast.message}
          duration={changeToast.duration}
          action={changeToast.change ? { label: 'Undo', run: undoChange } : undefined}
          dismissLabel="Dismiss exercise notification"
          onDismiss={() => setChangeToast(null)}
        />
      )}
      {inForeground && undoDeletion && (
        <Toast
          id={`${undoDeletion.kind}:${undoDeletion.set.key}`}
          message={undoDeletion.kind === 'rest' ? 'Rest time removed' : 'Set deleted'}
          duration="quick"
          action={{ label: 'Undo', run: undoLastDeletion }}
          dismissLabel="Dismiss deletion notification"
          onDismiss={() => setUndoDeletion(null)}
        />
      )}
      {showTimerDock && (
        <WorkoutTimerDock
          restSeconds={restLeft}
          restEndsAt={restEndsAt}
          restTotal={restTotal}
          restHidden={restHidden}
          paused={workoutPaused}
          onTogglePause={toggleWorkoutPause}
          onAdjust={adjustRestTimer}
          onHide={() => setRestHidden(true)}
          onShow={() => setRestHidden(false)}
          onEnd={cancelRestTimer}
          joined={Boolean(weeklySetsUpdate)}
        />
      )}
      {/* Minimised, the tab bar's Start button rings instead. */}
      {showRestDone && visibleInForeground && (
        <RestDoneBell endedAt={restDone.endedAt} next={restNextSet} onGo={goToRestNextSet} />
      )}
      {weeklySetsUpdate && (
        <WeeklySetsShelf
          update={weeklySetsUpdate}
          goal={muscleSetGoal}
          goals={muscleGoals}
          placement={
            showRestDone ? 'notch' : !showTimerDock ? 'alone' : restHidden ? 'notch' : 'pill'
          }
          onDismiss={() => setWeeklySetsUpdate(null)}
        />
      )}
      {!readOnly && (
        <div className="live-workout-actions">
          <button
            className="add-exercise-button pulse-button tonal block"
            type="button"
            onClick={openExercisePicker}
          >
            ＋ Add exercise
          </button>
          {saveNote && (
            <p className="workout-save-note" id="workout-save-note">
              {saveNote}
            </p>
          )}
          {initialWorkout ? (
            <button
              className="primary-action finish-workout-bottom"
              aria-describedby={saveNote ? 'workout-save-note' : undefined}
              disabled={saving}
              onClick={() => void finishWorkout()}
            >
              {saving ? 'Saving…' : 'Save workout'}
            </button>
          ) : (
            // Where the last ticked set leaves you, the same Finish as the header's.
            <button
              className="pulse-button block live-workout-finish-bottom"
              type="button"
              disabled={saving}
              aria-busy={saving}
              onClick={openFinishConfirmation}
            >
              Finish workout
            </button>
          )}
        </div>
      )}

      {inForeground && inactivePromptOpen && !initialWorkout && !deleteConfirmationOpen && (
        <InactiveWorkoutDialog
          name={liveIdentity.name}
          dateLabel={loggedLater ? shortDate(workoutDate) : undefined}
          startedAt={startedAt}
          endedAt={inactiveEndAt()}
          logged={unfinishedSetsLabel(setCounts)}
          tickedOnSave={setsTickedOnSave(movements)}
          resuming={Boolean(resumedWorkoutId)}
          saving={saving}
          onSave={() => {
            void finishWorkout(inactiveEndAt()).then((saved) => {
              if (saved) return;
              // Whatever blocked the save is explained on the workout screen.
              continueInactiveWorkout();
              onShow();
            });
          }}
          onResume={() => {
            continueInactiveWorkout();
            onShow();
          }}
          onDiscard={() => setDeleteConfirmationOpen(true)}
          onClose={continueInactiveWorkout}
        />
      )}

      {inForeground && discardChangesDialog}

      {inForeground && deleteConfirmationOpen && (
        <WorkoutCloseDialog
          editing={Boolean(initialWorkout)}
          resuming={Boolean(resumedWorkoutId)}
          workoutId={initialWorkout?.id}
          returnFocus={deleteButtonRef}
          onCancel={() => {
            setDeleteConfirmationOpen(false);
            window.requestAnimationFrame(() => deleteButtonRef.current?.focus());
          }}
          onConfirm={() => {
            cancelRestTimer();
            onDelete();
          }}
        />
      )}

      {inForeground && prDetail && (
        <PrDetailDialog detail={prDetail} onClose={() => setPrDetailFor(null)} />
      )}

      {inForeground && machineAssignmentError && (
        <PopupDialog
          title="Assign sets to machines"
          className="machine-assignment-dialog"
          onClose={() => setMachineAssignmentError(null)}
          actions={
            <button
              type="button"
              className="popup-primary-action"
              autoFocus
              onClick={() => {
                setMachineAssignmentError(null);
                window.requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLSelectElement>('.set-machine-select[data-unassigned="true"]')
                    ?.focus(),
                );
              }}
            >
              Choose machines
            </button>
          }
        >
          <p>
            {machineAssignmentError} has multiple machines selected. Choose a machine beneath each
            completed set before finishing the exercise or saving the workout, so its weights and
            progress are recorded against the right machine.
          </p>
        </PopupDialog>
      )}

      {visibleInForeground && typeSwap && (
        <WorkoutTypeSwapDialog
          offer={typeSwap}
          onSwap={swapTypeExercises}
          onKeep={() => setTypeSwap(null)}
        />
      )}
      {inForeground && warmupReviewOpen && warmupOnlyMovements.length > 0 && (
        <WarmupOnlyFinishDialog
          movements={warmupOnlyMovements}
          workingSets={setCounts.working.ticked}
          untickedSets={untickedSetCount}
          weightUnit={weightUnit}
          saving={saving}
          onKeepWorkingOut={() => setWarmupReviewOpen(false)}
          onFinishAsWarmups={() => {
            setWarmupReviewOpen(false);
            void finishWorkout();
          }}
          onFinishAsWorkingSets={finishAsWorkingSets}
        />
      )}

      {inForeground && timeEditorOpen && (
        <WorkoutTimeEditor
          title={loggedLater ? 'Workout time' : undefined}
          elapsedSeconds={
            loggedLater
              ? (loggedLaterMinutes ?? 0) * 60
              : workoutTimeSoFarSeconds(
                  activeElapsedSeconds(startedAt, pause),
                  previousDurationMinutes,
                )
          }
          savedMinutes={previousDurationMinutes}
          onClose={() => setTimeEditorOpen(false)}
          onSave={(seconds) => {
            if (loggedLater) {
              setDurationOverrideMinutes(Math.round(seconds / 60) || null);
              setTimeEditorOpen(false);
              return;
            }
            // A corrected clock replaces a fixed total kept from an earlier finish attempt. It is
            // the whole workout's time: a resumed workout's saved minutes are already in it.
            setDurationOverrideMinutes(null);
            setPause((current) =>
              withElapsedSeconds(
                current,
                startedAt,
                correctedSessionSeconds(seconds, previousDurationMinutes),
              ),
            );
            setTimeEditorOpen(false);
          }}
        />
      )}
      {inForeground && finishConfirmationOpen && (
        <PopupDialog
          title={finishBlocker ? "Can't finish yet" : 'Finish workout?'}
          size="compact"
          className="workout-finish-dialog"
          onClose={() => setFinishConfirmationOpen(false)}
          actionsClassName="workout-finish-actions"
          actions={
            <>
              <button
                type="button"
                className={finishBlocker ? 'popup-primary-action' : undefined}
                autoFocus
                onClick={() => setFinishConfirmationOpen(false)}
              >
                Keep working out
              </button>
              {!finishBlocker && (
                <button
                  type="button"
                  className="popup-primary-action"
                  disabled={saving}
                  onClick={confirmFinish}
                >
                  Finish workout
                </button>
              )}
            </>
          }
        >
          {finishBlocker ? (
            <p className="inline-error workout-finish-blocker" role="alert">
              {finishBlocker}
            </p>
          ) : (
            <>
              <p className="workout-finish-summary">
                <strong>{finishSummary.headline}</strong>
              </p>
              <p>{finishSummary.note}</p>
            </>
          )}
        </PopupDialog>
      )}

      {inForeground && nameEditorOpen && (
        <WorkoutNameDialog
          value={nameDraft}
          fallbackName={`${selectedType.name} workout`}
          onChange={setNameDraft}
          onCancel={() => setNameEditorOpen(false)}
          onSave={() => {
            setName(nameDraft.trim());
            setNameEditorOpen(false);
          }}
        />
      )}

      {inForeground && swapSheetMovement && (
        <ExerciseSwapSheet
          key={swapSheetMovement.key}
          exercise={swapSheetMovement.exercise}
          exercises={exercises}
          excludedIds={movements.map((item) => item.exercise.id)}
          recentExerciseIds={recentExerciseIds}
          lastDoneDates={lastDoneDates}
          onChoose={(replacement) => {
            setSwapSheetMovementKey(null);
            swapExercise(swapSheetMovement.key, replacement);
          }}
          onBrowseAll={() => {
            setSwapSheetMovementKey(null);
            setSwitchingMovementKey(swapSheetMovement.key);
            setPickerOpen(true);
          }}
          onClose={() => setSwapSheetMovementKey(null)}
        />
      )}

      {visibleInForeground && removingMovement && (
        <RemoveExerciseDialog
          name={removingMovement.exercise.name}
          onRemove={() => removeExercise(removingMovement)}
          onKeep={() => setRemovingMovementKey(null)}
        />
      )}

      {inForeground && reorderFromKey && (
        <ExerciseReorderSheet
          movements={movements}
          focusKey={reorderFromKey}
          onMove={(movementKey, targetKey) =>
            setMovements((current) => moveMovementTo(current, movementKey, targetKey))
          }
          onClose={() => setReorderFromKey(null)}
        />
      )}

      {inForeground && pickerOpen && (
        <ExercisePicker
          key={switchingMovementKey ? `switch-${switchingMovementKey}` : 'add-exercises'}
          exercises={exercises}
          excludedIds={movements.map((item) => item.exercise.id)}
          recentExerciseIds={recentExerciseIds}
          lastDoneDates={lastDoneDates}
          onFavoriteChange={onExerciseFavorite}
          onCreateExercise={onCreateExercise}
          singleSelect={switchingMovementKey !== null}
          workoutCategory={liveIdentity.category}
          onChoose={(selected, machineChoices) =>
            switchingMovementKey
              ? switchExercise(selected, machineChoices)
              : addExercises(selected, false, machineChoices)
          }
          onCreateSuperset={(selected, machineChoices) =>
            addExercises(selected, true, machineChoices)
          }
          onClose={closeExercisePicker}
        />
      )}

      {inForeground && supersetPickerKey && (
        <SupersetPicker
          key={supersetPickerKey}
          movementKey={supersetPickerKey}
          movements={movements}
          onClose={closeSupersetPicker}
          onSave={(partnerKeys) => saveSuperset(supersetPickerKey, partnerKeys)}
          onRemove={() => removeSuperset(supersetPickerKey)}
        />
      )}
    </section>
  );
}

function DismissibleInlineError({
  message,
  messageRef,
  onDismiss,
}: {
  message: string;
  messageRef: RefObject<HTMLDivElement | null>;
  onDismiss: () => void;
}) {
  return (
    <div className="inline-error inline-error-dismissible" role="alert" ref={messageRef}>
      <span>{message}</span>
      <button
        className="inline-error-dismiss"
        type="button"
        aria-label="Dismiss error"
        onClick={onDismiss}
      >
        <Icon name="close" />
      </button>
    </div>
  );
}

export function WorkoutCloseDialog({
  editing,
  resuming,
  workoutId = null,
  returnFocus,
  onCancel,
  onConfirm,
}: {
  editing: boolean;
  resuming: boolean;
  /** The saved workout being edited, whose deletion may cost borders. */
  workoutId?: string | null;
  /** The button that opened it, focused again when the border popup takes its place. */
  returnFocus?: RefObject<HTMLElement | null>;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const {
    loss,
    pending: checkingLoss,
    failed: checkFailed,
    retry: retryCheck,
  } = useBorderImpact(editing ? workoutId : null);
  // Borders and badges the delete would take away are shown full screen, in place of this dialog.
  if (editing && loss && hasLoss(loss)) {
    return (
      <BorderLossDialog
        borders={loss.borders}
        badges={loss.badges}
        returnFocus={returnFocus}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    );
  }
  return (
    <PopupDialog
      title={
        editing
          ? 'Delete this saved workout?'
          : resuming
            ? 'Discard this resumed session?'
            : 'Discard this workout?'
      }
      size="compact"
      className="workout-finish-dialog workout-discard-dialog"
      onClose={onCancel}
      actionsClassName="workout-finish-actions"
      actions={
        <>
          <button type="button" autoFocus onClick={onCancel}>
            Keep workout
          </button>
          <button
            type="button"
            className="popup-primary-action is-danger discard-workout-button"
            disabled={checkingLoss}
            onClick={checkFailed ? retryCheck : onConfirm}
          >
            {checkingLoss
              ? 'Checking awards…'
              : checkFailed
                ? 'Retry check'
                : editing
                  ? 'Delete workout'
                  : resuming
                    ? 'Discard session'
                    : 'Discard workout'}
          </button>
        </>
      }
    >
      <p>
        {editing
          ? checkFailed
            ? 'Could not check which awards you would lose.'
            : 'This workout will be removed from your history.'
          : resuming
            ? 'Changes made since resuming will be lost. The saved workout will stay in History.'
            : 'Your active workout, sets, and notes will be permanently removed. This cannot be undone.'}
      </p>
    </PopupDialog>
  );
}

function MovementCard({
  skipHighRepWarning,
  onSkipHighRepWarning,
  movement,
  bodyweight = null,
  showRestTimes,
  cardioFirst = false,
  number,
  history: exerciseHistory,
  historyMissing,
  onExerciseHistory,
  onNotesChange,
  onExerciseComplete,
  onUpdateSet,
  onToggleSet,
  onAddSet,
  onInsertSet,
  onSwitch,
  machineTipEligible,
  onRemove,
  onMachinePhotos,
  onMachineSettings,
  onMachineWeightsSaved,
  onSuggestedSets,
  prBadges,
  onShowPr,
  supersetLabel,
  supersetUpNext = false,
  onHold,
  onReorder,
  canReorder,
  onMoveSet,
  onDeleteSet,
  onRemoveRestTime,
  onSuperset,
  paceStrip,
}: {
  skipHighRepWarning: boolean;
  onSkipHighRepWarning: () => void;
  movement: DraftMovement;
  bodyweight?: number | null;
  /** In the editor of a cardio session, whose exercises show their measurements first. */
  cardioFirst?: boolean;
  showRestTimes: boolean;
  number: number;
  history: ExerciseHistoryEntry[];
  historyMissing: MissingRead | null;
  onExerciseHistory: () => void;
  /** Saves the exercise's note for this workout; absent while read-only. */
  onNotesChange?: (notes: string) => void;
  onExerciseComplete: (isComplete: boolean) => void;
  onUpdateSet: (setKey: string, update: Partial<DraftSet>) => void;
  onToggleSet: (item: DraftSet) => void;
  onAddSet: () => void;
  /** Adds a set before the set at this index (0 for the start of the list). */
  onInsertSet: (position: number) => void;
  onSwitch: () => void;
  machineTipEligible: boolean;
  onRemove: () => void;
  onMachinePhotos: (photoIds: string[], settings?: MachineSetting[], chosen?: boolean) => void;
  onMachineSettings: (settings: MachineSetting[]) => void;
  /** Normalising changed from the Machine sheet, so personal records are worked out again. */
  onMachineWeightsSaved?: () => void;
  /** Replace untouched suggested sets with these sets from an earlier session. */
  onSuggestedSets: (previous: TrackedSet[]) => void;
  prBadges: Map<string, string[]>;
  /** Opens the details of the PR this set earned. */
  onShowPr: (setKey: string) => void;
  supersetLabel: string | null;
  /** The next exercise to do in its superset or tri-set round. */
  supersetUpNext?: boolean;
  /** A field of this exercise took the focus, or the focus left the exercise. */
  onHold: (held: boolean) => void;
  onReorder: () => void;
  canReorder: boolean;
  onMoveSet: (fromIndex: number, toIndex: number) => void;
  onDeleteSet: (index: number) => void;
  onRemoveRestTime: (item: DraftSet) => void;
  onSuperset: (button: HTMLButtonElement) => void;
  paceStrip?: ReactNode;
}) {
  const tips = useTips();
  const { learn: learnTip } = tips;
  const hasRepRange = Boolean(movement.repRange);
  useEffect(() => {
    if (hasRepRange) learnTip('repRange');
  }, [hasRepRange, learnTip]);
  const cardio = movement.exercise.kind === 'cardio';
  const cardioFields = cardioFirst && cardio;
  // One logged entry stands as a form. With two machines pinned it keeps the row that chooses one.
  const singleEntry =
    cardioFields && movement.machinePhotoIds.length < 2 && isSingleCardioEntry(movement.sets);
  const weightUnit = useWeightUnit();
  const defaultRest = useDefaultRest();
  const extraRepsTracked = tracksExtraReps(movement.exercise, useExtraRepsEnabled());
  const onlyWarmupsLogged = !cardio && loggedOnlyWarmups(movement.sets);
  const allWorkingSetsDone = workingSetsDone(movement.sets);
  const footerFinishes = footerCollapseFinishes(movement);
  // Finished exercises open folded, but ticking sets never folds a card: only the collapse
  // controls do, so the next set stays in reach.
  const [expanded, setExpanded] = useState(!movement.isComplete);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  // Counts up each time the menu asks for the Machine sheet.
  const [machineSheetRequest, setMachineSheetRequest] = useState(0);
  const pinnedMachinePhotoId = movement.machinePhotoIds.at(-1);
  const [savedMachinePhotos, setSavedMachinePhotos] = useState<MachinePhoto[]>([]);
  const [savedMachineAliases, setSavedMachineAliases] = useState<ReadonlyMap<string, string>>(
    () => new Map(),
  );
  // Free weights and bodyweight exercises show the row only once a machine is saved for them.
  const machineRowShown =
    savedMachinePhotos.length > 0 ||
    movement.machinePhotoIds.length > 0 ||
    usesMachine(movement.exercise.equipment);
  const duplicateMachines = hasLikelyDuplicateMachines(
    savedMachinePhotos.map((photo) => photo.caption),
  );
  const [pendingSetCompletion, setPendingSetCompletion] = useState<{
    item: DraftSet;
    warning: SetEntryWarning;
  } | null>(null);
  const { value: heldHistory, focus: holdWhileTyping } = useHeldWhileTyping(
    exerciseHistory,
    onHold,
    pendingSetCompletion !== null,
  );
  // With a machine pinned, its own sessions supply the last date, history and rests.
  const history = useMemo(
    () => movementHistory(heldHistory, pinnedMachinePhotoId, savedMachineAliases),
    [heldHistory, pinnedMachinePhotoId, savedMachineAliases],
  );
  const lastSessionSets = useMemo(() => lastWorkingSessionSets(history), [history]);
  const machineSettingsUnloaded = movement.machineSettings === undefined;
  const onMachineSettingsRef = useRef(onMachineSettings);

  useEffect(() => {
    onMachineSettingsRef.current = onMachineSettings;
  }, [onMachineSettings]);

  useEffect(() => {
    // Choosing a saved machine records its settings; restored workouts keep their snapshot.
    if (cardio || !pinnedMachinePhotoId || !machineSettingsUnloaded) return;
    let cancelled = false;
    void api.getMachineSettings(movement.exercise.id, pinnedMachinePhotoId).then(
      ({ settings }) => {
        if (!cancelled) onMachineSettingsRef.current(settings);
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [cardio, movement.exercise.id, pinnedMachinePhotoId, machineSettingsUnloaded]);
  const [openOverrides, setOpenOverrides] = useState<Readonly<Record<string, boolean>>>({});
  const [restEdits, setRestEdits] = useState<Readonly<Record<string, number>>>({});
  const [typeMenuSetKey, setTypeMenuSetKey] = useState<string | null>(null);
  const [draggingSetKey, setDraggingSetKey] = useState<string | null>(null);
  const [dragTargetSetKey, setDragTargetSetKey] = useState<string | null>(null);
  // A set whose tick was pressed before anything was entered; cleared once it has a value.
  const [emptySetKey, setEmptySetKey] = useState<string | null>(null);
  // A set whose time field was left with text that is no time.
  const [refusedTimeKey, setRefusedTimeKey] = useState<string | null>(null);
  const barType = cardio ? null : barTypeForExercise(movement.exercise);
  const [plateSetKey, setPlateSetKey] = useState<string | null>(null);
  const plateSetIndex = movement.sets.findIndex((item) => item.key === plateSetKey);
  const plateSet = plateSetIndex < 0 ? null : movement.sets[plateSetIndex];
  const draggingSetKeyRef = useRef<string | null>(null);
  const dragTargetSetKeyRef = useRef<string | null>(null);
  const movementMenuRef = useRef<HTMLDetailsElement>(null);
  const setGridRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const setNumbers = setNumberLabels(movement.sets);
  // Spoken names go by the number a row shows, not by its place in the list.
  const names = setNames(movement.sets);
  // The bodyweight ratio is said once per exercise, under its sets. Its line is there from the start,
  // so ticking never moves a row, here or in the next exercise.
  const heaviestLine = cardio
    ? null
    : heaviestSetLine(movement.sets, bodyweight, weightUnit, loadKind(movement.exercise));

  useEffect(() => {
    if (!movement.isComplete) setExpanded(true);
  }, [movement.isComplete]);

  /**
   * Folds the card from its bottom edge, bringing its header back into view if it scrolled away.
   * Once it is green, it finishes the exercise too, as the header tick does.
   */
  function collapseFromFooter() {
    if (showUnreadableTime(cardRef.current)) return;
    if (footerFinishes) onExerciseComplete(true);
    setExpanded(false);
    window.requestAnimationFrame(() =>
      cardRef.current
        ?.querySelector('header')
        ?.scrollIntoView?.({ block: 'nearest', behavior: motionReduced() ? 'auto' : 'smooth' }),
    );
  }

  useEffect(() => {
    if (supersetUpNext) setExpanded(true);
  }, [supersetUpNext]);

  useEffect(() => {
    if (!typeMenuSetKey) return;

    const closeMenus = () => setTypeMenuSetKey(null);
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.set-type-picker')) {
        return;
      }
      closeMenus();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenus();
    };

    showWholeMenu(setGridRef.current?.querySelector('.set-type-menu'));
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [typeMenuSetKey]);
  useBackLayer(typeMenuSetKey !== null, () => setTypeMenuSetKey(null), setGridRef);
  useDetailsMenu(movementMenuRef);

  function closeMovementMenu() {
    if (movementMenuRef.current) movementMenuRef.current.open = false;
  }

  function clearSetDrag() {
    draggingSetKeyRef.current = null;
    dragTargetSetKeyRef.current = null;
    setDraggingSetKey(null);
    setDragTargetSetKey(null);
  }

  /** Incomplete cardio sets stay editable, including suggestions from the last session. */
  function isSetOpen(item: DraftSet) {
    return openOverrides[item.key] ?? (!item.completed && (cardio || !item.fromPrevious));
  }

  /** Pins a set open or closed; `null` returns it to the default for its state. */
  function setOpenOverride(setKey: string, open: boolean | null) {
    setOpenOverrides((current) => {
      if (open === null ? !(setKey in current) : current[setKey] === open) return current;
      const next = { ...current };
      if (open === null) delete next[setKey];
      else next[setKey] = open;
      return next;
    });
  }

  function openSet(setKey: string, focusField?: SetField) {
    // Render synchronously so the field can take focus inside the tap (iOS keyboard rule).
    flushSync(() => setOpenOverride(setKey, true));
    if (!focusField) return;
    setGridRef.current
      ?.querySelector<HTMLElement>(`[data-set-key="${setKey}"] [data-set-field="${focusField}"]`)
      ?.focus();
  }

  function completeSet(item: DraftSet) {
    onUpdateSet(item.key, { completed: !item.completed, rest_seconds: item.rest_seconds });
    clearRestEdit(item.key);
    setOpenOverride(item.key, null);
  }

  function clearRestEdit(setKey: string) {
    setRestEdits((current) => {
      const next = { ...current };
      delete next[setKey];
      return next;
    });
  }

  function editedRestSeconds(item: DraftSet) {
    const seconds = restEdits[item.key] ?? item.rest_seconds ?? 0;
    return seconds > 0 ? seconds : null;
  }

  function removeRest(item: DraftSet) {
    clearRestEdit(item.key);
    onRemoveRestTime(item);
  }

  /**
   * The tick logs an open set and folds it away; on a folded logged set it unticks and opens it.
   */
  function checkSet(item: DraftSet, index: number) {
    if (showUnreadableTime(setGridRef.current?.querySelector(`[data-set-key="${item.key}"]`)))
      return;
    const finishingEdit = item.completed && isSetOpen(item);
    if (item.completed) setOpenOverride(item.key, null);
    if (finishingEdit) {
      if (!cardio) onUpdateSet(item.key, { rest_seconds: editedRestSeconds(item) });
      clearRestEdit(item.key);
    } else {
      requestSetCompletion(
        !cardio && !item.completed && isSetOpen(item)
          ? { ...item, rest_seconds: editedRestSeconds(item) }
          : item,
        index,
      );
    }
  }

  function requestSetCompletion(item: DraftSet, index: number) {
    if (item.completed) {
      onToggleSet(item);
      return;
    }
    if (!hasRecordedPerformance(movement.exercise.kind, item)) {
      // Nothing to log yet: open the set at the field it needs instead of ticking it.
      setEmptySetKey(item.key);
      openSet(item.key, cardio ? 'duration' : 'reps');
      return;
    }

    const warning = unusualSetEntryWarning(
      {
        reps: item.reps,
        weightKg: item.weight_kg,
        referenceWeightKg: referenceSetWeight(movement.sets, index),
        skipHighRepWarning,
        usualReps: usualExerciseReps(movement.sets, exerciseHistory),
      },
      weightUnit,
    );
    if (warning) {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      setPendingSetCompletion({ item, warning });
      return;
    }
    completeSet(item);
  }

  function beginSetDrag(handle: HTMLButtonElement, pointerId: number, setKey: string) {
    handle.setPointerCapture(pointerId);
    draggingSetKeyRef.current = setKey;
    dragTargetSetKeyRef.current = setKey;
    setDraggingSetKey(setKey);
    setDragTargetSetKey(setKey);
  }

  function moveSetDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!draggingSetKeyRef.current) return;
    event.preventDefault();
    event.stopPropagation();

    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLElement>('.set-details[data-set-key]');
    const targetKey = target?.dataset.setKey;
    if (targetKey && movement.sets.some((item) => item.key === targetKey)) {
      dragTargetSetKeyRef.current = targetKey;
      setDragTargetSetKey(targetKey);
    }

    const scrollEdge = 64;
    if (event.clientY < scrollEdge) window.scrollBy({ top: -12, behavior: 'auto' });
    if (event.clientY > window.innerHeight - scrollEdge) {
      window.scrollBy({ top: 12, behavior: 'auto' });
    }
  }

  function finishSetDrag(event: ReactPointerEvent<HTMLButtonElement>) {
    if (!draggingSetKeyRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const fromIndex = movement.sets.findIndex((item) => item.key === draggingSetKeyRef.current);
    const toIndex = movement.sets.findIndex((item) => item.key === dragTargetSetKeyRef.current);
    if (fromIndex >= 0 && toIndex >= 0 && fromIndex !== toIndex) onMoveSet(fromIndex, toIndex);
    clearSetDrag();
  }

  function renderSetDragHandle(item: DraftSet, index: number) {
    return (
      <SetDragHandle
        setName={names[index]}
        disabled={movement.sets.length < 2}
        onStart={(handle, pointerId) => beginSetDrag(handle, pointerId, item.key)}
        onPointerMove={moveSetDrag}
        onPointerUp={finishSetDrag}
        onCancel={clearSetDrag}
        onMoveEarlier={() => {
          if (index > 0) onMoveSet(index, index - 1);
        }}
        onMoveLater={() => {
          if (index < movement.sets.length - 1) onMoveSet(index, index + 1);
        }}
      />
    );
  }

  function renderRowCompleteButton(item: DraftSet, index: number) {
    const open = isSetOpen(item);
    // The name stays when a set is ticked: `aria-pressed` says whether it is.
    const label =
      item.completed && open ? `Done editing ${names[index]}` : `Complete ${names[index]}`;
    return (
      <button
        type="button"
        // A logged set opened for editing shows the blue editing tick until it is confirmed.
        className={`row-complete-button ${item.completed && !open ? 'done' : ''}`}
        aria-label={label}
        aria-pressed={item.completed}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          checkSet(item, index);
        }}
      >
        <Icon name="check" />
      </button>
    );
  }

  function renderCompletedSetActions(item: DraftSet, index: number) {
    return (
      <span
        className="set-actions-menu completed-summary-actions"
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
      >
        {renderSetDragHandle(item, index)}
      </span>
    );
  }

  function renderSetTypeButton(item: DraftSet, index: number) {
    if (cardio) {
      return <span className="set-number-cell set-number-normal">{index + 1}</span>;
    }
    const kind = setKindOf(item);
    const menuOpen = typeMenuSetKey === item.key;
    const workingNumber =
      movement.sets.slice(0, index).filter((candidate) => setKindOf(candidate) === 'normal')
        .length + 1;
    return (
      <span className="set-type-picker" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className={`set-number-cell set-number-${kind}`}
          aria-label={`${names[index][0].toUpperCase()}${names[index].slice(1)} type: ${setTypeTitle(item)}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setTypeMenuSetKey(menuOpen ? null : item.key)}
        >
          {setNumbers[index]}
        </button>
        {menuOpen && (
          <span
            className="app-menu set-type-menu"
            role="menu"
            aria-label={`Type for ${names[index]}`}
          >
            {SET_KINDS.map((option) => (
              <button
                key={option.kind}
                type="button"
                role="menuitemradio"
                aria-checked={option.kind === kind}
                onClick={() => {
                  if (option.kind !== kind) {
                    // Editing clears the suggestion flag; keep a folded row folded.
                    if (!isSetOpen(item)) setOpenOverride(item.key, false);
                    onUpdateSet(item.key, setKindUpdate(option.kind));
                  }
                  setTypeMenuSetKey(null);
                }}
              >
                <b className={`set-number-cell set-number-${option.kind}`} aria-hidden="true">
                  {option.letter ?? workingNumber}
                </b>
                {option.label}
              </button>
            ))}
          </span>
        )}
      </span>
    );
  }

  function cardioFacts(item: DraftSet) {
    const facts = cardioSetFacts(movement.exercise, item, cardioFields);
    if (!facts.length) return 'No result entered';
    // In pairs, so a second line doesn't hold a single measurement when there are four.
    return (
      <span className="cardio-facts">
        {facts.map(
          (fact, index) =>
            index % 2 === 0 && (
              <span key={fact}>
                <span>{fact} </span>
                {facts[index + 1] && <span>{facts[index + 1]} </span>}
              </span>
            ),
        )}
      </span>
    );
  }

  function renderEffort(item: DraftSet) {
    return (
      <select
        data-set-field="rpe"
        data-rpe={item.rpe ?? undefined}
        className={item.rpe === null ? 'is-empty' : ''}
        value={item.rpe ?? ''}
        onChange={(event) => onUpdateSet(item.key, { rpe: numberOrNull(event.target.value) })}
        aria-label="RPE"
      >
        <option value="">–</option>
        {RPE_OPTIONS.map((rpe) => (
          <option key={rpe} value={rpe}>
            {rpe}
          </option>
        ))}
      </select>
    );
  }

  /** A scanned screenshot is the finished set, so it is logged and folds away. */
  function logScan(item: DraftSet, scan: CardioScreenshotScan) {
    onUpdateSet(item.key, { ...cardioSetUpdateFromScan(scan), completed: true });
    setOpenOverride(item.key, null);
  }

  function renderSetSummary(item: DraftSet, index: number) {
    // An unticked row without an RPE shows last time's, faintly, as a guide.
    const lastRpe =
      item.rpe === null && !item.completed && !cardio
        ? (matchingLastSessionSet(movement.sets, index, lastSessionSets)?.rpe ?? null)
        : null;
    const valueButton = (field: SetField, label: string, className: string, value: ReactNode) => (
      <button
        type="button"
        className={`completed-set-value ${className}`}
        data-rpe={field === 'rpe' ? (item.rpe ?? undefined) : undefined}
        aria-label={`${label} for ${names[index]}`}
        onClick={(event) => {
          event.stopPropagation();
          openSet(item.key, field);
        }}
      >
        {value}
      </button>
    );
    return (
      <>
        <div className="completed-set-summary" onClick={() => openSet(item.key)}>
          {renderSetTypeButton(item, index)}
          {cardio ? (
            valueButton(
              'duration',
              'Edit time and distance',
              'completed-set-cardio',
              cardioFacts(item),
            )
          ) : (
            <>
              {prBadges.has(item.key) ? (
                // The badge is its own button beside the weight, so it can open the PR's details.
                <div className="completed-set-value completed-set-weight has-pr">
                  <button
                    type="button"
                    className="completed-set-weight-edit"
                    aria-label={`Edit weight for ${names[index]}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      openSet(item.key, 'weight');
                    }}
                  >
                    <span className="set-weight-value">
                      {item.weight_kg === null ? '–' : formatWeight(item.weight_kg, weightUnit)}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`pr-badge${isAllTimePr(prBadges.get(item.key)!) ? ' is-all-time' : ''}`}
                    aria-haspopup="dialog"
                    aria-label={`${prBadgeLabel(prBadges.get(item.key)!)} details for ${names[index]}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      onShowPr(item.key);
                    }}
                  >
                    {prBadgeLabel(prBadges.get(item.key)!)}
                  </button>
                </div>
              ) : (
                valueButton(
                  'weight',
                  'Edit weight',
                  'completed-set-weight',
                  <span className="set-weight-value">
                    {item.weight_kg === null ? '–' : formatWeight(item.weight_kg, weightUnit)}
                  </span>,
                )
              )}
              {valueButton('reps', 'Edit repetitions', 'completed-set-reps', item.reps ?? '–')}
            </>
          )}
          {valueButton(
            'rpe',
            'Edit RPE',
            lastRpe === null ? 'completed-set-rpe' : 'completed-set-rpe is-last-time',
            item.rpe ?? lastRpe ?? '–',
          )}
          {renderRowCompleteButton(item, index)}
          {renderCompletedSetActions(item, index)}
        </div>
        {!cardio && hasExtraReps(item) && (
          <button
            type="button"
            className="completed-set-extra-reps num"
            aria-label={`Edit ${extraRepsLabel(item)} for ${names[index]}`}
            onClick={() =>
              openSet(item.key, EXTRA_REP_KINDS.find(({ field }) => (item[field] ?? 0) > 0)?.field)
            }
          >
            {extraRepsText(item)}
          </button>
        )}
        {item.notes && (
          <button
            type="button"
            className="completed-set-note"
            aria-label={`Edit note for ${names[index]}`}
            onClick={() => openSet(item.key, 'notes')}
          >
            {item.notes}
          </button>
        )}
      </>
    );
  }

  function refuseTime(setKey: string, refused: boolean) {
    setRefusedTimeKey((current) => (refused ? setKey : current === setKey ? null : current));
  }

  /** What is wrong with a set's entry, tied to the field it belongs to. */
  function entryProblem(item: DraftSet, text: string | null) {
    const id = `set-entry-error-${item.key}`;
    return {
      invalid: text ? { 'aria-invalid': true, 'aria-describedby': id } : {},
      message: text && (
        <p id={id} className="set-entry-error" role="alert">
          {text}
        </p>
      ),
    };
  }

  function renderSetEditor(item: DraftSet, index: number) {
    const suggested = item.fromPrevious ? ', suggested value' : '';
    const missingEntry =
      emptySetKey === item.key && !hasRecordedPerformance(movement.exercise.kind, item);
    const { invalid: entryInvalid, message: entryError } = entryProblem(
      item,
      refusedTimeKey === item.key
        ? UNREADABLE_TIME
        : !missingEntry
          ? null
          : cardio
            ? 'Enter a time, distance or another measurement to log this set.'
            : 'Enter reps to log this set.',
    );
    return (
      <div className={`set-editor ${item.completed ? 'completed' : ''}`}>
        {renderSetTypeButton(item, index)}
        {cardioFields ? (
          <span className="cardio-set-result num">{cardioFacts(item)}</span>
        ) : cardio ? (
          <>
            <CardioTimeInput
              seconds={item.duration_seconds}
              suggested={item.fromPrevious}
              onUpdate={(update) => onUpdateSet(item.key, update)}
              onRefused={(refused) => refuseTime(item.key, refused)}
              {...entryInvalid}
            />
            <input
              data-set-field="distance"
              inputMode="decimal"
              type="number"
              min="0"
              step="0.1"
              value={item.distance_km ?? ''}
              onChange={(event) =>
                onUpdateSet(item.key, { distance_km: numberOrNull(event.target.value) })
              }
              aria-label="Distance kilometres"
            />
          </>
        ) : (
          <>
            <WeightInput
              data-set-field="weight"
              weightKg={item.weight_kg}
              onWeightChange={(weight_kg) => onUpdateSet(item.key, { weight_kg })}
              selectOnFocus
              aria-label={`Weight ${weightUnitName(weightUnit)}${suggested}`}
            />
            <input
              data-set-field="reps"
              inputMode="numeric"
              type="text"
              value={item.reps ?? ''}
              onFocus={(event) => {
                if (item.reps !== null) selectInputValue(event.currentTarget);
              }}
              onClick={(event) => {
                if (item.reps !== null) selectInputValue(event.currentTarget);
              }}
              onChange={(event) =>
                onUpdateSet(item.key, { reps: numberOrNull(event.target.value) })
              }
              aria-label={`Repetitions${suggested}`}
              {...entryInvalid}
            />
          </>
        )}
        {!cardioFields && renderEffort(item)}
        {renderRowCompleteButton(item, index)}
        {renderCompletedSetActions(item, index)}
        <div className="set-editor-extras">
          {entryError}
          {!cardio && (extraRepsTracked || hasExtraReps(item)) && (
            <div className="set-editor-metrics set-editor-extra-reps">
              {EXTRA_REP_KINDS.map(({ field, label }) => (
                <label key={field}>
                  {label} reps
                  <input
                    data-set-field={field}
                    inputMode="numeric"
                    type="text"
                    value={item[field] ?? ''}
                    onFocus={(event) => {
                      if (item[field] != null) selectInputValue(event.currentTarget);
                    }}
                    onChange={(event) =>
                      onUpdateSet(item.key, { [field]: wholeNumberOrNull(event.target.value) })
                    }
                    aria-label={`${label} reps for ${names[index]}`}
                  />
                </label>
              ))}
            </div>
          )}
          {cardioFields && (
            <CardioSetFields
              exercise={movement.exercise}
              item={item}
              onUpdate={(update) => onUpdateSet(item.key, update)}
              timeProps={entryInvalid}
              onTimeRefused={(refused) => refuseTime(item.key, refused)}
              effort={renderEffort(item)}
            />
          )}
          <div className="set-editor-tools">
            {!cardio && (
              <label className="set-editor-rest">
                Rest after
                <RestTimeSelect
                  seconds={restEdits[item.key] ?? item.rest_seconds ?? 0}
                  label={`Rest time for ${names[index]}`}
                  onChange={(seconds) =>
                    setRestEdits((current) => ({ ...current, [item.key]: seconds }))
                  }
                />
              </label>
            )}
            <button
              type="button"
              className="set-editor-delete"
              aria-label={`Delete ${names[index]}`}
              onClick={() => {
                if (movement.sets.length > 1) tips.event('menu-delete', 'swipe', 3);
                onDeleteSet(index);
              }}
            >
              <Icon name="trash" />
              Delete
            </button>
          </div>
          {cardio && !cardioFields && (
            <CardioSetFields
              besideRow
              exercise={movement.exercise}
              item={item}
              onUpdate={(update) => onUpdateSet(item.key, update)}
            />
          )}
          <textarea
            data-set-field="notes"
            className="set-editor-note"
            rows={2}
            value={item.notes ?? ''}
            onChange={(event) => onUpdateSet(item.key, { notes: event.target.value || null })}
            placeholder="Add a note"
            aria-label={`Note for ${names[index]}`}
          />
          {cardio && <CardioSetScreenshotUpload onScan={(scan) => logScan(item, scan)} />}
        </div>
        {renderPrCallout(item)}
      </div>
    );
  }

  function renderPrCallout(item: DraftSet) {
    return (
      prBadges.has(item.key) && (
        <div className="pr-callout" role="status">
          <button
            type="button"
            className="pr-callout-button"
            aria-haspopup="dialog"
            onClick={() => onShowPr(item.key)}
          >
            🏆 {prBadgeLabel(prBadges.get(item.key)!)}
          </button>
        </div>
      )
    );
  }

  function renderCardioEntry(item: DraftSet) {
    const { invalid, message } = entryProblem(
      item,
      refusedTimeKey === item.key ? UNREADABLE_TIME : null,
    );
    return (
      <div className="cardio-entry-row" data-set-key={item.key}>
        <CardioEntryForm
          exercise={movement.exercise}
          item={item}
          onUpdate={(update) => onUpdateSet(item.key, update)}
          timeProps={invalid}
          onTimeRefused={(refused) => refuseTime(item.key, refused)}
          problem={message}
          effort={renderEffort(item)}
          notes={movement.notes}
          onNotesChange={onNotesChange}
          onScan={(scan) => logScan(item, scan)}
        />
        {renderPrCallout(item)}
      </div>
    );
  }

  useFlipAnimation(setGridRef, movement.sets.map((item) => item.key).join('|'));
  useExpandAnimation(setGridRef);
  useCollapseAnimation(cardRef, expanded);

  return (
    <article
      {...holdWhileTyping}
      ref={cardRef}
      className={`movement-card panel ${expanded ? '' : 'is-collapsed'} ${supersetLabel ? 'superset-card' : ''}`}
      data-flip-key={movement.key}
    >
      {supersetLabel && (
        <div className="superset-ribbon">
          <span>{supersetLabel}</span>
          {supersetUpNext && <b className="superset-up-next">Up next</b>}
        </div>
      )}
      <header onClick={() => setExpanded((current) => !current)}>
        <ExerciseIcon
          exercise={movement.exercise}
          number={number}
          warning={onlyWarmupsLogged && movement.isComplete}
        />
        <div>
          <div className="movement-title-row">
            <h2>
              <button
                type="button"
                className="movement-history-link"
                onClick={(event) => {
                  event.stopPropagation();
                  onExerciseHistory();
                }}
                title="View full history"
              >
                {movement.exercise.name}
              </button>
            </h2>
          </div>
          {movement.exercise.is_custom && <small className="custom-exercise-label">Custom</small>}
          <p>
            {[movement.exercise.muscle_group, movement.exercise.equipment]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {!cardio && history[0] && (
            <p className="movement-last-session">
              <span className="sr-only">Last done </span>
              <time dateTime={history[0].workoutDate}>
                {lastDoneShort(history[0].workoutDate, localDate())}
              </time>
            </p>
          )}
          {!expanded && (
            <span className="movement-completed-summary">
              {foldedMovementSummary(movement.sets, cardio)}
            </span>
          )}
        </div>
        <div className="movement-header-actions" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className="movement-expand-toggle"
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${movement.exercise.name}`}
            aria-expanded={expanded}
            onClick={() => setExpanded((current) => !current)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m4 7 6 6 6-6" />
            </svg>
          </button>
          <button
            type="button"
            className={`exercise-complete-button ${movement.isComplete ? 'active' : ''}`}
            aria-label={
              movement.isComplete
                ? `Mark ${movement.exercise.name} as not finished`
                : `Finish ${movement.exercise.name}`
            }
            aria-pressed={movement.isComplete}
            onClick={() => {
              const next = !movement.isComplete;
              if (next && showUnreadableTime(cardRef.current)) return;
              onExerciseComplete(next);
              closeMovementMenu();
            }}
          >
            <Icon name="check" />
          </button>
          <details className="movement-overflow" ref={movementMenuRef}>
            <summary aria-label={`Actions for ${movement.exercise.name}`}>⋮</summary>
            <div className="app-menu movement-overflow-menu">
              <button
                type="button"
                onClick={() => {
                  setHistoryOpen((current) => !current);
                  closeMovementMenu();
                }}
              >
                <span aria-hidden="true">
                  <Icon name="history" />
                </span>
                {historyOpen ? 'Hide recent history' : 'Recent history'}
              </button>
              {singleEntry && (
                <button
                  type="button"
                  onClick={() => {
                    closeMovementMenu();
                    // The rows that replace the form would not have its text.
                    if (!showUnreadableTime(cardRef.current)) onAddSet();
                  }}
                >
                  <span aria-hidden="true">
                    <Icon name="plus" />
                  </span>
                  Add set
                </button>
              )}
              {onNotesChange && !singleEntry && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setNoteOpen(true);
                    closeMovementMenu();
                  }}
                >
                  <span aria-hidden="true">
                    <Icon name="edit" />
                  </span>
                  {movement.notes.trim() ? 'Edit note' : 'Add note'}
                </button>
              )}
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  setCreditsOpen(true);
                  closeMovementMenu();
                }}
              >
                <span aria-hidden="true">
                  <Icon name="help" />
                </span>
                Muscle credits
              </button>
              {!cardio && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setMachineSheetRequest((request) => request + 1);
                    closeMovementMenu();
                  }}
                >
                  <span aria-hidden="true">
                    <Icon name="camera" />
                  </span>
                  Machine
                </button>
              )}
              <button
                type="button"
                className={supersetLabel ? 'active' : ''}
                onClick={(event) => {
                  closeMovementMenu();
                  onSuperset(event.currentTarget);
                }}
                aria-haspopup="dialog"
              >
                <span aria-hidden="true">
                  <Icon name="link" />
                </span>
                {supersetLabel ? 'Edit superset' : 'Group as superset'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSwitch();
                  closeMovementMenu();
                }}
              >
                <span aria-hidden="true">⇄</span>
                Swap exercise
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                disabled={!canReorder}
                onClick={() => {
                  onReorder();
                  closeMovementMenu();
                }}
              >
                <span aria-hidden="true">
                  <Icon name="reorder" />
                </span>
                Reorder exercises
              </button>
              <button
                type="button"
                className="is-danger"
                onClick={() => {
                  // The question that may follow gives focus back to the menu's button.
                  movementMenuRef.current?.querySelector('summary')?.focus({ preventScroll: true });
                  onRemove();
                  closeMovementMenu();
                }}
              >
                <span aria-hidden="true">
                  <Icon name="trash" />
                </span>
                Remove exercise
              </button>
            </div>
          </details>
        </div>
      </header>
      {expanded && paceStrip}
      {onNotesChange && !singleEntry && (movement.notes.trim() || history[0]?.movementNotes) && (
        // This workout's note, or last time's (faint) until one is written.
        <button
          type="button"
          className={`movement-note-line${movement.notes.trim() ? '' : ' is-last-time'}`}
          aria-label={`${movement.notes.trim() ? 'Edit' : 'Add'} note for ${movement.exercise.name}`}
          onClick={() => setNoteOpen(true)}
        >
          {movement.notes.trim() || `Last time: ${history[0]?.movementNotes}`}
        </button>
      )}

      <ExerciseMuscleHelp
        exercise={movement.exercise}
        open={creditsOpen}
        onClose={() => setCreditsOpen(false)}
      />
      {noteOpen && onNotesChange && (
        <MovementNoteDialog
          exerciseName={movement.exercise.name}
          value={movement.notes}
          onSave={(notes) => {
            onNotesChange(notes);
            setNoteOpen(false);
          }}
          onClose={() => setNoteOpen(false)}
        />
      )}
      {expanded && !cardio && movement.repRange && (
        <p className="movement-rep-target">
          {progressionHint(
            movement.repRange,
            progressionTarget(movement.repRange, lastSessionSets, weightUnit, movement.exercise),
            weightUnit,
          )}
        </p>
      )}
      {historyOpen && (
        <section
          className="movement-history"
          aria-label={`${movement.exercise.name} recent history`}
        >
          <header>
            <div>
              <p className="section-kicker">RECENT HISTORY</p>
              <h3>Last performed</h3>
            </div>
          </header>
          {history.length ? (
            history.slice(0, 1).map((entry) => (
              <article className="movement-history-entry" key={entry.workoutId}>
                <header>
                  <strong>{prettyDate(entry.workoutDate)}</strong>
                  <small>{entry.workoutName}</small>
                </header>
                {entry.sets.length > 0 && (
                  <HistorySetFlow
                    activity={movement.exercise.name}
                    sets={entry.sets}
                    personalRecords={[]}
                    loadKind={loadKind(movement.exercise)}
                  />
                )}
                {entry.sets
                  .filter((item) => item.notes)
                  .map((item) => (
                    <small className="movement-history-set-note" key={item.id}>
                      Set {item.order_index + 1}: {item.notes}
                    </small>
                  ))}
                {entry.movementNotes && <MovementNotes notes={entry.movementNotes} />}
              </article>
            ))
          ) : (
            <p className="movement-history-empty">
              {historyMissing
                ? missingFigures(historyMissing, 'previous entries')
                : 'No previous entries for this exercise yet.'}
            </p>
          )}
        </section>
      )}

      {!cardio && (
        <TipSlot
          id={duplicateMachines ? 'mergeMachines' : 'machine'}
          eligible={
            duplicateMachines || (machineTipEligible && movement.machinePhotoIds.length === 0)
          }
        >
          <MachineChooser
            key={movement.exercise.id}
            exercise={movement.exercise}
            selectedIds={movement.machinePhotoIds}
            settings={movement.machineSettings}
            autoPinLastUsed={!movement.machinePhotosInitialized}
            hidden={!machineRowShown}
            openRequest={machineSheetRequest}
            weightUnit={weightUnit}
            onWeightsSaved={onMachineWeightsSaved}
            onChange={(photoIds, settings, chosen) => {
              onMachinePhotos(photoIds, settings, chosen);
              const pinned = photoIds.at(-1);
              const canonical = (id: string | undefined) =>
                (id && savedMachineAliases.get(id)) ?? id;
              if (chosen && canonical(pinned) !== canonical(pinnedMachinePhotoId)) {
                onSuggestedSets(
                  machineSuggestionSource(exerciseHistory, pinned, savedMachineAliases),
                );
              }
            }}
            onPhotosLoaded={(photos) => {
              setSavedMachinePhotos(photos);
              const aliases = machineAliases(photos);
              setSavedMachineAliases(aliases);
              for (const set of movement.sets) {
                const canonical = set.machine_photo_id && aliases.get(set.machine_photo_id);
                if (canonical && canonical !== set.machine_photo_id) {
                  onUpdateSet(set.key, { machine_photo_id: canonical });
                }
              }
            }}
          />
        </TipSlot>
      )}

      {singleEntry && renderCardioEntry(movement.sets[0])}
      {!singleEntry && (
        <div
          className={`set-grid set-grid-${cardio ? 'cardio' : 'strength'}`}
          ref={setGridRef}
          role="group"
          aria-label={`${movement.exercise.name} sets`}
        >
          <div className="set-grid-head">
            {cardio ? (
              <>
                <span>Set</span>
                {cardioFields ? (
                  <span className="cardio-result-head">Result</span>
                ) : (
                  <>
                    <span>Min</span>
                    <span>Km</span>
                  </>
                )}
                <span>RPE</span>
              </>
            ) : (
              <>
                <span>Set</span>
                <span>Weight ({weightUnit})</span>
                <span>Reps</span>
                <span>RPE</span>
                {barType && (
                  <div className="set-grid-plates">
                    <TipSlot
                      id="plates"
                      eligible={movement.sets.some((set) => (set.weight_kg ?? 0) >= 60)}
                    >
                      <button
                        type="button"
                        className="plate-calculator-button"
                        aria-label={`Plate calculator for ${movement.exercise.name}`}
                        disabled={movement.sets.length === 0}
                        onClick={() => {
                          closeMovementMenu();
                          // The next set to lift, or the last one once every set is ticked.
                          const next =
                            movement.sets.find((item) => !item.completed) ?? movement.sets.at(-1);
                          if (next) {
                            tips.learn('plates');
                            setPlateSetKey(next.key);
                          }
                        }}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M1.5 12h2M20.5 12h2M8.5 12h7" />
                          <rect x="3.5" y="8" width="2.5" height="8" rx="1" />
                          <rect x="6" y="5" width="2.5" height="14" rx="1" />
                          <rect x="15.5" y="5" width="2.5" height="14" rx="1" />
                          <rect x="18" y="8" width="2.5" height="8" rx="1" />
                        </svg>
                        <span aria-hidden="true">Plates</span>
                      </button>
                    </TipSlot>
                  </div>
                )}
              </>
            )}
          </div>
          {movement.sets.length > 0 && <SetInsertRow onInsert={() => onInsertSet(0)} />}
          {movement.sets.map((item, index) => {
            const open = isSetOpen(item);
            const restShown = restRowShown(item, cardio, showRestTimes);
            // Between two sets; after the last set, Add set below does the same job.
            const insertAfter = index < movement.sets.length - 1 && (
              <SetInsertButton
                beforeSet={names[index + 1]}
                onInsert={() => onInsertSet(index + 1)}
              />
            );
            const restHistory = item.machine_photo_id
              ? historyOnMachine(exerciseHistory, item.machine_photo_id, savedMachineAliases)
              : history;
            return (
              <Fragment key={item.key}>
                <SwipeToDeleteSetRow
                  flipKey={item.key}
                  label={names[index]}
                  disabled={movement.sets.length < 2}
                  overlayOpen={typeMenuSetKey === item.key}
                  onDelete={() => {
                    tips.learn('swipe');
                    onDeleteSet(index);
                  }}
                >
                  <div
                    className={`set-details ${item.completed ? 'completed' : ''} ${item.fromPrevious ? 'previous-set-details' : ''} ${open ? 'is-open' : ''} ${draggingSetKey === item.key ? 'set-dragging' : ''} ${dragTargetSetKey === item.key && draggingSetKey !== item.key ? 'set-drop-target' : ''}`}
                    data-set-key={item.key}
                    data-set-type={cardio ? 'normal' : setKindOf(item)}
                    data-expand-key={item.key}
                    data-expanded={open}
                  >
                    {open ? renderSetEditor(item, index) : renderSetSummary(item, index)}
                    {movement.machinePhotoIds.length > 1 && (
                      <label className="set-machine-assignment">
                        <span>Machine</span>
                        <select
                          className="set-machine-select"
                          aria-label={`Machine for ${names[index]}`}
                          data-unassigned={
                            !movement.machinePhotoIds.includes(item.machine_photo_id ?? '')
                          }
                          value={
                            movement.machinePhotoIds.includes(item.machine_photo_id ?? '')
                              ? (item.machine_photo_id ?? '')
                              : ''
                          }
                          onChange={(event) =>
                            onUpdateSet(item.key, {
                              machine_photo_id: event.target.value || null,
                            })
                          }
                        >
                          <option value="">Choose machine</option>
                          {movement.machinePhotoIds.map((id, photoIndex) => (
                            <option key={id} value={id}>
                              {savedMachinePhotos.find((photo) => photo.id === id)?.caption ||
                                `Machine ${photoIndex + 1}`}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                </SwipeToDeleteSetRow>
                {restShown ? (
                  <SwipeToDeleteSetRow
                    flipKey={`${item.key}:rest`}
                    label={`rest after ${names[index]}`}
                    onDelete={() => removeRest(item)}
                  >
                    <SetRestControl
                      seconds={item.rest_seconds!}
                      setName={names[index]}
                      suggested={restIsSuggestion(item)}
                      onChange={(seconds) => {
                        clearRestEdit(item.key);
                        if (seconds === 0) removeRest(item);
                        else onUpdateSet(item.key, { rest_seconds: seconds });
                      }}
                      leading={insertAfter}
                    />
                  </SwipeToDeleteSetRow>
                ) : (
                  insertAfter && (
                    <SetInsertRow
                      afterSet={names[index]}
                      beforeSet={names[index + 1]}
                      onInsert={() => onInsertSet(index + 1)}
                      onAddRest={
                        !cardio && showRestTimes
                          ? (seconds) =>
                              onUpdateSet(item.key, { rest_seconds: seconds, restRevealed: true })
                          : undefined
                      }
                      suggestedRest={restToAdd(movement.sets, index, restHistory, defaultRest)}
                    />
                  )
                )}
              </Fragment>
            );
          })}
          {!cardio && (heaviestLine || bodyweight != null) && (
            <p className="heaviest-set-line num">{heaviestLine}</p>
          )}
        </div>
      )}
      {pendingSetCompletion && (
        <SetEntryConfirmationDialog
          warning={pendingSetCompletion.warning}
          confirmLabel="Add set"
          onCancel={() => setPendingSetCompletion(null)}
          onConfirm={(skipWarning) => {
            if (skipWarning) onSkipHighRepWarning();
            completeSet(pendingSetCompletion.item);
            setPendingSetCompletion(null);
          }}
        />
      )}
      {!singleEntry && (
        <div className="movement-card-footer">
          <button type="button" className="add-set-button pulse-button tonal" onClick={onAddSet}>
            ＋ Add set
          </button>
          <button
            type="button"
            className={`movement-collapse-button pulse-button${allWorkingSetsDone ? ' is-done' : ''}`}
            aria-label={`${footerFinishes ? 'Finish and collapse' : 'Collapse'} ${movement.exercise.name}`}
            onClick={collapseFromFooter}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m4 13 6-6 6 6" />
            </svg>
          </button>
        </div>
      )}
      {plateSet && barType && (
        <PlateCalculatorDialog
          exercise={movement.exercise}
          barType={barType}
          setLabel={
            /^\d+$/.test(setNumbers[plateSetIndex])
              ? `Set ${setNumbers[plateSetIndex]}`
              : (SET_KINDS.find((kind) => kind.letter === setNumbers[plateSetIndex])?.label ??
                'Set')
          }
          weightKg={plateSet.weight_kg}
          onUse={(weightKg) => onUpdateSet(plateSet.key, { weight_kg: weightKg })}
          onClose={() => setPlateSetKey(null)}
        />
      )}
    </article>
  );
}

/** A saved session's machine photo, opened under its exercise in History. */

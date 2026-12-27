import { TipsProvider, useTipActions } from './Tips';
import { SetupGuideHost } from './SetupGuide';
import { captureAccountCacheScope } from './accountCacheScope';
import { useActiveWorkoutReminder } from './activeWorkoutReminder';
import { useActiveWorkoutSync } from './activeWorkoutSync';
import { useWorkoutSyncQuestion } from './useWorkoutSyncQuestion';
import { useWorkoutAutoSaveAccount } from './workoutAutoSaveChoice';
import { REMOTE_WORKOUT_APPLIED } from './activeWorkoutEvents';
import {
  useCallback,
  useContext,
  startTransition,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ContextType, ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  ApiError,
  api,
  isConnectionFailure,
  revisionAfterSave,
  revisionAtSignIn,
  SAVED_COPY_AFTER_MS,
  type OpeningRead,
  type SavedStartupData,
} from './api';
import { WorkoutBrowser } from './lazyScreens';
import { saveBodyFatCheckIn, saveBodyweightCheckIn } from './bodyweightCheckIn';
import { useBodyMeasurementSync } from './useBodyMeasurementSync';
import { TrainingPreferencesProvider } from './TrainingPreferencesProvider';
import { WorkoutTypesProvider } from './WorkoutTypesProvider';
import { useWorkoutTypes } from './workoutTypesContext';
import { TrainingSplitEditor } from './lazyScreens';
import { builtinTypeColors, startUnderSavedType } from './workoutTypes';
import { splitSkipMessage, splitSkipMove } from './splitSkip';
import type { PlannedStart } from './PlannedDaySheet';
import { useWeightUnit } from './trainingPreferencesContext';
import { shouldShowRestAlertReminder } from './restAlertReminderState';
import type {
  BodyMeasurement,
  DashboardData,
  Exercise,
  ExerciseCreateInput,
  PersonalRecord,
  ProfileBorder,
  SharedProfileSummary,
  TrackedWorkout,
  WeeklyMuscleContribution,
  WorkoutCategory,
  WorkoutImportOptions,
  WorkoutInput,
  WorkoutType,
  WorkoutRecommendation,
} from './types';
import {
  loadBodyTrendPreference,
  saveBodyTrendPreference,
  type BodyTrendPreference,
} from './bodyTrendPreference';
import { type OlderHistoryProps } from './WorkoutCalendar';
import {
  appendOlderWorkouts,
  hasOlderHistory,
  initialHistoryStart,
  keepLoadedBefore,
  olderHistoryWindow,
  prependOlderDays,
  withWorkout,
} from './historyWindow';
import { newestFirst } from './workoutOrder';
import { useTrainingDataSync } from './useTrainingDataSync';
import { needsTrainingRefresh, revisionChanged } from './trainingRevision';
import { tipWorkoutCount } from './tipTriggers';
import { ExerciseCreditsContext } from './exerciseCreditsContext';
import { finishedMuscleSourcesFor } from './liveMuscleSets';
import { useLiveMuscleSets } from './useLiveMuscleSets';
import { ReleaseAnnouncement } from './lazyScreens';
import { useReleaseAnnouncement } from './useReleaseAnnouncement';
import { onTrainingRevision, usePresenceConnection } from './presence';
import { ReleaseAnnouncementContext } from './releaseAnnouncementContext';
import { useAppUpdates } from './useAppUpdates';
import { AppUpdateBanner } from './AppUpdateBanner';
import { OfflineNotice } from './OfflineNotice';
import { AppUpdateCheck } from './AppUpdateCheck';
import { CLIENT_VERSION } from './clientVersion';
import { HomeScreenGuide } from './lazyScreens';
import { WeeklyReviewPrompt } from './lazyScreens';
import { useHomeScreenGuide } from './useHomeScreenGuide';
import { AppGuide } from './lazyScreens';
import {
  appGuideWaiting,
  finishAppGuide,
  finishAppTour,
  importStepWaiting,
  nextOnboardingPrompt,
} from './appGuideState';
import { ImportHistoryPrompt } from './lazyScreens';
import { BackgroundActivityBar } from './BackgroundActivityBar';
import { CachedTabPanel } from './CachedTabPanel';
import { usePrefetchScreens } from './screenPrefetch';
import { onPopupsClosed, popupOpen } from './popupsClosed';
import { showFirstDashboard } from './firstHome';
import { EdgeSwipeBack } from './EdgeSwipeBack';
import { closeTopOverlay, overlayOpen, overlaysChanged, watchOverlays } from './overlayBack';
import { useExerciseLibrary } from './useExerciseLibrary';
import {
  restTimerPreferenceEnabled,
  saveRestTimerPreference,
  restTimesPreferenceEnabled,
  saveRestTimesPreference,
} from './restTimerPreference';
import { motionReduced } from './motion';
import { AppHistory, POPUP_VIEW, type ShowPlace } from './appHistory';
import {
  appTabFromHash,
  historySectionForTab,
  isAppHistoryState,
  isHomePlace,
  isMainTabScreen,
  mainTabFor,
  tabScrollKey,
  type AppTab,
  type HistorySection,
  type MainTab,
} from './appNavigation';
import { AppTabBar } from './AppTabBar';
import { HomeEditGuard } from './HomeEditGuard';
import { useHomeLayout } from './useHomeLayout';
import { SettingsButton, TodayScreen, TodaySkeleton } from './TodayScreen';
import { ScreenSkeleton } from './lazyFallbacks';
// B5 (data): the import's confirmations, shared with the app.
import { importSavedMessage, importUndoneMessage } from './workoutImportMessages';
import { WorkoutShareCard } from './lazyScreens';
import { sessionTemplateFor, weekStartDayFrom, type SessionTemplate } from './trainingSummary';
import { useUpNextSession } from './upNext';
import { upNextDone } from './upNextDone';
import { upNextToday } from './upNextToday';
import { typeSessionTemplate } from './routines';
import { localDate, mergeUniqueById } from './utils';
import { VideoUpload } from './lazyScreens';
import { ProfileScreen } from './lazyScreens';
import { SharedProfileScreen } from './lazyScreens';
import type { LinkedWorkout } from './SharedProfiles';
import { onSharedProfileRequested } from './sharedProfileRequest';
import { FriendsActivityCard } from './FriendsActivity';
import { SocialScreen } from './lazyScreens';
import { ActiveWorkoutSyncDialog } from './lazyScreens';
import { RestAlertReminder } from './lazyScreens';
import { TrainTogetherStartSheet } from './lazyScreens';
import { SettingsNavigationContext, type SettingsJump } from './settingsNavigationContext';
import { SETTINGS_GROUP_LABELS, isSettingsGroupId, type SettingsGroupId } from './settingsGroups';
import type { SettingsDestination } from './settingsSearchIndex';
import { useOpenFeedbackCount } from './friendsActivityData';
import { AccountHeaderActions } from './AccountHeaderActions';
import { AdminScreen } from './lazyScreens';
import {
  onAdminAccountFocusRequested,
  requestAdminAccountFocus,
  takeAdminAccountFromUrl,
} from './adminAccountFocus';
import { canUploadVideos, useUserSession } from './userContext';
import { useSavedCardioPreferences } from './useSavedCardioPreferences';
import { useWorkoutShareReminder } from './useWorkoutShareReminder';
import { cardioSessionCelebration } from './cardioRecords';
import {
  OUTDATED_CLIENT_MESSAGE,
  useFinishedWorkoutQueue,
  type SavedFromQueue,
} from './useFinishedWorkoutQueue';
import { finishedWorkoutKey, noteNamedRecords, readFinishedWorkouts } from './finishedWorkoutQueue';
import { useDeferredDelete } from './useDeferredDelete';
import { usePendingCommentSender } from './pendingComments';
import {
  dashboardWithoutWorkout,
  queuedWorkoutIds,
  WORKOUT_SYNCING_MESSAGE,
  workoutBlockedWhileSyncing,
} from './workoutDeletion';
import { isPendingWorkoutId } from './pendingWorkoutPreview';
import {
  dashboardWithPreviews,
  waitingWorkoutPreviews,
  workoutsWithPreviews,
} from './homePendingWorkouts';
import { PendingWorkoutSaveCard } from './PendingWorkoutSaveCard';
import { AppNoticesContext, useAppNotices, useAppNoticesContext } from './appNotices';
import { useLaunchPrompt } from './useLaunchPrompt';
import { useWorkoutConflictPrompt, WorkoutEditDiscarded } from './useWorkoutConflictPrompt';
import { WorkoutEditKeptOpen } from './editAwardLoss';
import { loggerSessionKey, nextLoggerSession, type LoggerSession } from './loggerSession';
import { LiveWorkoutSheet, FinishedWorkoutPopup } from './lazyScreens';
import { multiMachineExerciseId } from './machineUsage';
import { onTipTarget, type TipAction } from './tipActions';
import { Toast, useToast } from './Toast';
import { UnlockCelebrations } from './lazyScreens';
import type { MoreRewards } from './UnlockSpotlight';
import type { CollectionPlace } from './ProfileBorderPicker';
import { moreRewardsLabel } from './moreRewardsLabel';
import { CollectionPrefetch } from './CollectionPrefetch';
import { cachedCollection } from './collectionStore';
import { TrainingBlockDialog } from './lazyScreens';
import {
  buildFinishSummary,
  finishSummaryIsFor,
  namedRecords,
  finishSummaryTimeLeft,
  finishSummaryWorkoutGone,
  readFinishSummary,
  writeFinishSummary,
  type FinishSummary,
} from './finishSummary';
import type { SaveHold, SplitDraft } from './RoutinePanel';
import type { LiveWorkoutSummary } from './liveWorkoutSummary';
import { type LeaveGuard } from './WorkoutEditGuard';
import type { ShowExerciseRef } from './ProgressScreen';
import {
  ACTIVE_WORKOUT_DRAFT_KEY,
  clearActiveWorkoutDraft,
  isExpiredEmptyWorkoutDraft,
  readActiveWorkoutDraft,
  savedWorkoutMatchesOldDraft,
} from './workoutDraft';
import { setOpeningSettled } from './openingSettled';
import { completionRecordDetail } from './recordLabels';
import { restoreWorkoutDraftMovements } from './workoutMovements';
import { keepSentCardioMetrics, withSentCardioMetrics } from './cardioWorkout';
import { keepConfirmedSaves, upsertWorkoutByRecency } from './workoutHistory';
import { savedWorkoutBodyweight } from './relativeStrength';
import { TrainingBlocksProvider } from './TrainingBlocksProvider';
import { readDashboardCache } from './workoutCache';
import {
  HOME_READS_WAITING,
  missingRead,
  readsOnScreen,
  SCREEN_READS,
  STILL_LOADING_AFTER_MS,
  withHomeReads,
  type HomeReadState,
  type HomeWait,
} from './homePendingReads';
import { checkConnectionNow, isSavedCopy, isUsingSavedData } from './connectionStatus';
import { PullRefresh } from './PullRefresh';
import { useConfirmedSaves, useWithConfirmedSaves } from './useConfirmedSaves';
import { primeBodyGoalsFromDevice } from './bodyScreenData';
import { useBodyScreenPrefetch } from './useBodyScreenPrefetch';
import { reloadPullRefreshParts } from './pullToRefresh';
import { trainingDataActivityLabel } from './trainingDataRefresh';
import {
  TRAINING_READS,
  readsToRequest,
  unansweredRefresh,
  type RefreshTarget,
  type TrainingRead,
  type UnansweredRefresh,
} from './trainingRefreshRetry';
import {
  captureFriendInvite,
  clearFriendInvite,
  FRIEND_INVITE_EVENT,
  pendingFriendInvite,
} from './friendInvite';
import { BodyCompositionScreen } from './lazyScreens';
import { CardioScreen } from './lazyScreens';
import { onWorkoutFocusRequested } from './workoutFocus';
import { onSavedWorkoutRequested, type SavedWorkoutRequest } from './savedWorkoutRequest';
import {
  friendRequestSentNotice,
  joinWaitsForEditNotice,
  leaveFailedNotice,
  memberName,
  partners as sessionPartners,
  TRAIN_ERRORS,
  type TrainMember,
  type TrainSession,
  type TrainTogetherRead,
} from './trainTogether';
import { partnerStartTemplate, unmatchedExercisesNotice } from './partnerStart';
import {
  captureTrainInvite,
  claimTrainInviteToken,
  pendingTrainInvite,
  releaseTrainInviteToken,
  takePendingTrainInvite,
  TRAIN_INVITE_EVENT,
} from './trainTogetherInvite';
import { usePartnerPalettes, useTrainTogether } from './useTrainTogether';
import { TrainTogetherPartnerView } from './lazyScreens';
import { TrainTogetherSheet } from './lazyScreens';
import type { DescribeFinish } from './finishLines';
import { type HistoryBaselines } from './WorkoutLoggerScreen';
import { InteractiveWorkoutCalendar } from './InteractiveWorkoutCalendar';
import { OverlayScreenHeader } from './OverlayScreenHeader';
import {
  WorkoutLogger,
  WorkoutRecovery,
  ProgressScreen,
  SettingsScreen,
  HistoryScreen,
  SharedWorkoutHistory,
} from './lazyScreens';

// Screens that live in their own files; re-exported for existing imports of './App'.
export { BodyCompositionScreen, CardioScreen, ProgressScreen, SharedWorkoutHistory };

type BackgroundActivity = { id: number; label: string };
/** A start on hold, and the saved workout it repeats, if it does. */
type WaitingStart = { run: () => void; finish: () => void; workoutId?: string };

/** Set just before the reload that follows a backup restore, so it can be confirmed. */
const BACKUP_RESTORED_KEY = 'relay-backup-restored';
const BACKUP_RESTORED_MESSAGE = 'Backup restored.';

/** Read once per page load: whether this load follows a backup restore. */
function takeBackupRestoredFlag(): boolean {
  try {
    if (window.sessionStorage.getItem(BACKUP_RESTORED_KEY) !== '1') return false;
    window.sessionStorage.removeItem(BACKUP_RESTORED_KEY);
    return true;
  } catch {
    return false;
  }
}

let backupRestoredNotice = typeof window !== 'undefined' && takeBackupRestoredFlag();

export function App() {
  const { user } = useUserSession();
  useWorkoutAutoSaveAccount(user?.id ?? null);
  const notices = useAppNotices(user?.id ?? null);
  const announcement = useReleaseAnnouncement(user?.id ?? null, user?.created_at ?? null, notices);
  return (
    <TrainingPreferencesProvider>
      <WorkoutTypesProvider>
        <AppNoticesContext.Provider value={notices}>
          <ReleaseAnnouncementContext.Provider value={announcement}>
            <TrainingBlocksProvider key={user?.id}>
              <TipsProvider key={user?.id} account={user?.id ?? null}>
                <AppContent />
              </TipsProvider>
            </TrainingBlocksProvider>
          </ReleaseAnnouncementContext.Provider>
        </AppNoticesContext.Provider>
      </WorkoutTypesProvider>
    </TrainingPreferencesProvider>
  );
}

function AppContentProviders({
  exercises,
  updatePartialSets,
  settingsJump,
  openSetting,
  children,
}: {
  exercises: Exercise[];
  updatePartialSets: (id: string, enabled: boolean, weekStart: string) => Promise<Exercise>;
  settingsJump: SettingsJump | null;
  openSetting: (destination: SettingsDestination) => void;
  children: ReactNode;
}) {
  const actions = useRef({ updatePartialSets, openSetting });
  actions.current = { updatePartialSets, openSetting };
  // Kept until their data changes: a new value would render every screen that reads it, the
  // hidden ones included, in the middle of a tab switch.
  const exerciseCredits = useMemo<ContextType<typeof ExerciseCreditsContext>>(
    () => ({
      exercises,
      updatePartialSets: (...change) => actions.current.updatePartialSets(...change),
    }),
    [exercises],
  );
  const settingsNavigation = useMemo<ContextType<typeof SettingsNavigationContext>>(
    () => ({
      request: settingsJump,
      navigate: (destination) => actions.current.openSetting(destination),
    }),
    [settingsJump],
  );
  return (
    <ExerciseCreditsContext.Provider value={exerciseCredits}>
      <SettingsNavigationContext.Provider value={settingsNavigation}>
        {children}
      </SettingsNavigationContext.Provider>
    </ExerciseCreditsContext.Provider>
  );
}

function AppContent() {
  const { configure: configureTips } = useTipActions();
  const [settingsJump, setSettingsJump] = useState<SettingsJump | null>(null);
  const settingsJumpSerial = useRef(0);
  const initialHistoryState = isAppHistoryState(window.history.state) ? window.history.state : null;
  const [settingsGroup, setSettingsGroup] = useState<SettingsGroupId | null>(() => {
    if (new URLSearchParams(window.location.search).has('youtube')) return 'data';
    const { tab, view } = initialHistoryState ?? {};
    return tab === 'settings' && isSettingsGroupId(view) ? view : null;
  });
  const { user, signingIn = false, confirmed: sessionConfirmed = true } = useUserSession();
  usePresenceConnection(user?.id ?? null);
  // The workout just finished, in a pop-up over Home until it is closed or the next one starts.
  const [finishSummary, setFinishSummary] = useState<FinishSummary | null>(null);
  // Without accounts there is one person on the device, kept under a fixed name.
  const finishSummaryOwner = user?.id ?? 'device';
  useEffect(() => {
    setFinishSummary(readFinishSummary(finishSummaryOwner, Date.now()));
  }, [finishSummaryOwner]);
  const finishSummaryRef = useRef(finishSummary);
  finishSummaryRef.current = finishSummary;
  /** Pop-ups closed on this visit. What one already said is not said again once it has synced. */
  const closedFinishes = useRef<FinishSummary[]>([]);
  const [finishShareOpen, setFinishShareOpen] = useState(false);
  function rememberFinish(summary: FinishSummary | null) {
    if (finishSummaryRef.current?.news) closedFinishes.current.push(finishSummaryRef.current);
    setFinishSummary(summary);
    setFinishShareOpen(false);
    writeFinishSummary(finishSummaryOwner, summary);
  }
  /** Closes the pop-up once fresh history no longer has its workout: it was deleted. */
  function forgetFinishIfGone(loaded: TrackedWorkout[], loadedFrom: string) {
    const summary = finishSummaryRef.current;
    const waiting = readFinishedWorkouts().map(({ pendingSave }) => ({
      id: pendingSave.workoutId,
      client_session_id: pendingSave.payload.client_session_id,
    }));
    if (summary && finishSummaryWorkoutGone(summary, loaded, waiting, loadedFrom))
      rememberFinish(null);
  }
  // The pop-up also goes when the app has stayed open, or been asleep, past its time.
  useEffect(() => {
    if (!finishSummary) return;
    const expire = () => {
      if (finishSummaryTimeLeft(finishSummary, Date.now()) >= 0) return;
      setFinishSummary(null);
      writeFinishSummary(finishSummaryOwner, null);
    };
    const timer = window.setTimeout(
      expire,
      finishSummaryTimeLeft(finishSummary, Date.now()) + 1000,
    );
    // A sleeping phone does not run timers, so look again whenever the app comes back.
    document.addEventListener('visibilitychange', expire);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', expire);
    };
  }, [finishSummary, finishSummaryOwner]);
  /** The exercise whose Machine weights should open when its progress page next shows. */
  const [machineWeightsFor, setMachineWeightsFor] = useState<string | null>(null);
  /** Counts requests to open the weight goal form, from a tip. */
  const [bodyGoalRequest, setBodyGoalRequest] = useState(0);
  const [tipBlocksOpen, setTipBlocksOpen] = useState(false);
  const announcement = useContext(ReleaseAnnouncementContext)!;
  const appUpdates = useAppUpdates();
  const updateCheck = {
    available: appUpdates.available,
    status: appUpdates.status,
    onCheck: appUpdates.check,
  };
  const appNotices = useAppNoticesContext();
  const homeScreenGuide = useHomeScreenGuide(user?.id ?? null, announcement.checked);
  const [guideWaiting, setGuideWaiting] = useState(() => user !== null && appGuideWaiting(user.id));
  const [guideRequested, setGuideRequested] = useState(false);
  const [importStepPending, setImportStepPending] = useState(
    () => user !== null && importStepWaiting(user.id),
  );
  const [csvGuideOpen, setCsvGuideOpen] = useState(false);
  const guideReturnTab = useRef<AppTab | null>(null);
  const videosAllowed = canUploadVideos(user);
  const isAdmin = user?.is_admin === true;
  const [tab, setTabState] = useState<AppTab>(() => {
    const initialTab = initialHistoryState
      ? initialHistoryState.tab
      : appTabFromHash(window.location.hash);
    // Which member was open is not kept across a reload, so show your own profile.
    return initialTab === 'shared-profile' ? 'profile' : initialTab;
  });
  const [appHistory] = useState(() => new AppHistory());
  const initialExerciseId =
    initialHistoryState?.tab === 'progress' ? (initialHistoryState.view ?? null) : null;
  /** The page open inside a screen, if any, as its history entry names it. */
  const viewsRef = useRef<{ dashboard?: 'edit'; settings?: SettingsGroupId; progress?: string }>({
    settings: settingsGroup ?? undefined,
    progress: initialExerciseId ?? undefined,
  });
  const home = useHomeLayout(tab === 'dashboard');
  const homeRef = useRef(home);
  homeRef.current = home;
  const contentRef = useRef<HTMLElement>(null);
  const openFeedback = useOpenFeedbackCount(
    tab === 'dashboard' ||
      tab === 'settings' ||
      tab === 'profile' ||
      tab === 'body' ||
      tab === 'social' ||
      historySectionForTab(tab) !== null,
    isAdmin,
  );
  const scrollPositionsRef = useRef(new Map<number, number>());
  /** Each main screen's scroll, restored when the tab bar selects it again. */
  const tabScrollRef = useRef(new Map<AppTab, number>());
  const restoreScrollRef = useRef<number | null>(null);
  /** Counts tab-bar taps on the current tab, which return Training to its exercise list. */
  const [tabRootRequest, setTabRootRequest] = useState(0);
  const navigationActionRef = useRef<ShowPlace | 'pop'>('replace');
  const currentTabRef = useRef(tab);
  const initialRefreshStartedRef = useRef(false);
  const backgroundActivityIdRef = useRef(0);
  const refreshGenerationRef = useRef(0);
  const refreshingDataRef = useRef(0);
  const trainingRevisionRef = useRef<string | null>(null);
  /** The last refresh the server did not fully answer, until one is; see `readsToRequest`. */
  const unansweredRefreshRef = useRef<UnansweredRefresh | null>(null);
  /** A revision pushed while the app was too busy to refresh for it, until a check settles it. */
  const missedRevisionRef = useRef<string | null>(null);
  const dashboardDateRef = useRef(localDate());
  // The day is read while drawing, so a new one draws the app again: on return, or while it is open.
  const [, setDay] = useState(localDate);
  useEffect(() => {
    const look = () => setDay(localDate());
    const timer = window.setInterval(look, 30_000);
    window.addEventListener('focus', look);
    document.addEventListener('visibilitychange', look);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', look);
      document.removeEventListener('visibilitychange', look);
    };
  }, []);
  const [dataRevision, setDataRevision] = useState<string | null>(null);
  const [visitedTabs, setVisitedTabs] = useState(() => new Set<AppTab>([tab]));
  // Record the visit before rendering the panels, like Training's visited sections. An effect
  // here would render every mounted screen a second time just after the first paint.
  if (!visitedTabs.has(tab)) setVisitedTabs(new Set([...visitedTabs, tab]));
  const [dashboardAsRead, setDashboard] = useState<DashboardData | null>(null);
  const [exerciseCatalogue, setExerciseCatalogue] = useState<{
    exercises: Exercise[];
    loaded: boolean;
    error: string | null;
  }>({ exercises: [], loaded: false, error: null });
  const { exercises } = exerciseCatalogue;
  const setExercises = (update: Exercise[] | ((current: Exercise[]) => Exercise[])) => {
    exerciseEditsRef.current += 1;
    setExerciseCatalogue((current) => ({
      ...current,
      exercises: typeof update === 'function' ? update(current.exercises) : update,
    }));
  };
  const [workoutsAsRead, setWorkouts] = useState<TrackedWorkout[]>([]);
  const confirmedSaves = useConfirmedSaves(user?.id ?? null);
  // What was read can be older than a deletion or a change made here.
  const { dashboard, workouts } = useWithConfirmedSaves(
    dashboardAsRead,
    workoutsAsRead,
    confirmedSaves,
    exercises,
  );
  // Workouts and calendar days are loaded from this date onwards; older ones load on demand.
  const [historyStart, setHistoryStart] = useState(() => initialHistoryStart());
  const historyStartRef = useRef(historyStart);
  // Where the recent months began when the app opened, before any older ones were loaded.
  const [recentHistoryStart] = useState(historyStart);
  const [olderHistory, setOlderHistory] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });
  const loadingOlderHistoryRef = useRef(false);
  const [historyBaselines, setHistoryBaselines] = useState<HistoryBaselines | null>(null);
  const historyBaselinesRef = useRef(historyBaselines);
  historyBaselinesRef.current = historyBaselines;
  /** The read of them under way. */
  const baselinesReadRef = useRef<Promise<boolean> | null>(null);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const bodyMeasurementSync = useBodyMeasurementSync(user?.id ?? null, setMeasurements);
  const [personalRecords, setPersonalRecords] = useState<PersonalRecord[]>([]);
  const [completionRecords, setCompletionRecords] = useState<PersonalRecord[]>([]);
  const [shareReminder] = useWorkoutShareReminder();
  const [cardioShare, setCardioShare] = useState<{
    workout: TrackedWorkout;
    records: number;
  } | null>(null);
  const [restTimerEnabled, setRestTimerEnabled] = useState(restTimerPreferenceEnabled);
  /** When the workout was started that wants to ask about rest alerts, until that is closed. */
  const [restAlertsAskedAt, setRestAlertsAskedAt] = useState<number | null>(null);
  const closeRestAlertReminder = useCallback(() => setRestAlertsAskedAt(null), []);
  const [showRestTimes, setShowRestTimes] = useState(restTimesPreferenceEnabled);
  // The live workout's rest end, so the tab bar can count it down away from the workout.
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  // When a finished rest is waiting for the next set, so the tab bar's bell can ring.
  const [restDoneAt, setRestDoneAt] = useState<number | null>(null);
  // Bumped by the ringing bell to open the workout at the next set.
  const [restGoRequest, setRestGoRequest] = useState(0);
  const [liveWorkoutSummary, setLiveWorkoutSummary] = useState<LiveWorkoutSummary | null>(null);
  // A new border or badge's celebration is open; other prompts and tips wait for it.
  const [unlockSpotlightOpen, setUnlockSpotlightOpen] = useState(false);
  /** Rewards a celebration ended without showing, until a toast has said so. */
  const [moreRewards, setMoreRewards] = useState<MoreRewards | null>(null);
  /** Where the profile opens the Collection as it shows. */
  const [collectionToOpen, setCollectionToOpen] = useState<CollectionPlace | null>(null);
  // Asked for once: opening another screen first, say before the profile has loaded, drops it.
  useEffect(() => {
    if (tab !== 'profile') setCollectionToOpen(null);
  }, [tab]);
  const [weeklyReviewOpen, setWeeklyReviewOpen] = useState(false);
  /** What wants to open by itself: last week's review, and rewards. */
  const [weeklyReviewWaiting, setWeeklyReviewWaiting] = useState(false);
  const [rewardsWaiting, setRewardsWaiting] = useState<'earned-reward' | 'reward' | null>(null);
  const [workoutResumeRequest, setWorkoutResumeRequest] = useState(0);
  const [navDirection, setNavDirection] = useState<'forward' | 'back'>('forward');
  const [bodyTrendPreference, setBodyTrendPreference] = useState(loadBodyTrendPreference);
  const workoutTypes = useWorkoutTypes();
  const weightUnit = useWeightUnit();
  const upNextDate = localDate();
  const recommendation = useMemo(
    () =>
      upNextToday(
        dashboard?.recommendation,
        dashboard?.training_split,
        workoutTypes.types,
        upNextDate,
      ),
    [dashboard?.recommendation, dashboard?.training_split, upNextDate, workoutTypes.types],
  );
  const upNext = useUpNextSession(recommendation, workouts);
  // On a rest day, the Start menu's Up next starts the split's next training day instead.
  const nextTrainingDay = useUpNextSession(
    upNext.isRestDay ? recommendation?.next_training_day : null,
    workouts,
  );
  const startMenuUpNext = upNext.isRestDay ? nextTrainingDay : upNext;
  const [splitMoving, setSplitMoving] = useState(false);
  // Up next's split day and the workout day after it, while that day can be skipped.
  const splitSkip = useMemo(
    () =>
      splitSkipMove(
        dashboard?.training_split,
        upNext.recommendation,
        upNext.needsSplitUpdate,
        localDate(),
      ),
    [dashboard?.training_split, upNext.recommendation, upNext.needsSplitUpdate],
  );
  const workoutTypeColors = useMemo(
    () => builtinTypeColors(workoutTypes.types),
    [workoutTypes.types],
  );
  const [workoutStartDate, setWorkoutStartDate] = useState(localDate());
  const [editingWorkout, setEditingWorkout] = useState<TrackedWorkout | null>(null);
  /** Kept by the open editor: whether it holds changes that are not saved yet. */
  const unsavedEditRef = useRef(false);
  /** Set by the open editor: asks before Back throws away its unsaved changes. */
  const workoutEditGuardRef = useRef<LeaveGuard | null>(null);
  /** Set by the open split editor, which closes with its page: asks before another screen opens. */
  const splitEditGuardRef = useRef<LeaveGuard | null>(null);
  const splitSaveHoldRef = useRef<SaveHold | null>(null);
  /** Opens a screen nobody tapped for just now. A split being saved is stored first. */
  const openUninvited = (open: () => void) => {
    if (splitSaveHoldRef.current) splitSaveHoldRef.current(open);
    else open();
  };
  const [resumingWorkoutId, setResumingWorkoutId] = useState<string | null>(() => {
    const draft = readActiveWorkoutDraft();
    return draft?.pendingSave ? null : (draft?.resumingWorkoutId ?? null);
  });
  /** A popup over a saved workout's editor: closing the editor would lose what was typed there. */
  const popupOverEdit = () =>
    workoutEditGuardRef.current !== null && currentTabRef.current === 'log' && popupOpen();
  const [activeWorkoutStartedAt, setActiveWorkoutStartedAt] = useState<number | null>(() => {
    const draft = readActiveWorkoutDraft();
    return draft?.pendingSave ? null : (draft?.startedAt ?? null);
  });
  const [historyOpenId, setHistoryOpenId] = useState<string | null>(null);
  // The opened shared profile; each opening refetches it, while Back reveals the cached screen.
  const [sharedProfile, setSharedProfile] = useState<{
    id: string;
    name: string;
    opened: number;
    workout?: LinkedWorkout;
    /** Opened from a friend QR code, before its name has loaded. */
    invite?: boolean;
  } | null>(null);
  const [friendInvite, setFriendInvite] = useState(() => pendingFriendInvite());
  const [historyExerciseId, setHistoryExerciseId] = useState(initialExerciseId);
  /** The screen the open exercise was opened from; missing for the list of exercises. */
  const [exerciseOpener, setExerciseOpener] = useState(initialHistoryState?.from);
  const showExerciseRef: ShowExerciseRef = useRef(null);
  const homeEditGuardRef = useRef<LeaveGuard | null>(null);
  const [historyMovementId, setHistoryMovementId] = useState<string | null>(null);
  const [historyOpenCount, setHistoryOpenCount] = useState(0);
  const [cardioTrendRequest, setCardioTrendRequest] = useState(0);
  const sectionFromTab = historySectionForTab(tab);
  const [lastHistorySection, setLastHistorySection] = useState<HistorySection>(
    sectionFromTab ?? 'history',
  );
  if (sectionFromTab && sectionFromTab !== lastHistorySection) {
    setLastHistorySection(sectionFromTab);
  }
  const historySection = sectionFromTab ?? lastHistorySection;
  const historyGroupVisited =
    sectionFromTab !== null ||
    visitedTabs.has('training') ||
    visitedTabs.has('history') ||
    visitedTabs.has('progress') ||
    visitedTabs.has('cardio');
  const [workoutTemplate, setWorkoutTemplate] = useState<SessionTemplate | null>(null);
  const [splitDestination, setSplitDestination] = useState<{
    routineId?: string;
    edit?: boolean;
    draft?: SplitDraft;
    opened?: number;
  }>({});
  /** A split whose save failed after they had left its editor. Its message is the way back. */
  const [lostSplit, setLostSplit] = useState<{
    account: string | undefined;
    splitId: string;
    message: string;
    edit: () => void;
    shown: boolean;
  } | null>(null);
  // The type chosen from the Start menu's Cardio option, before any exercise is added.
  const [workoutStartCategory, setWorkoutStartCategory] = useState<WorkoutCategory | null>(null);
  const [workoutStartType, setWorkoutStartType] = useState<WorkoutType | null>(null);
  const [loading, setLoading] = useState(true);
  // Screens and dialogs in files of their own download once the first screen is showing.
  usePrefetchScreens(!loading || dashboard !== null);
  // The revision the server reported when it confirmed who is signed in. With it, the first
  // reads and the other tabs' background loads all start together instead of in turn.
  const [startRevision] = useState(() => (user ? revisionAtSignIn(user) : null));
  // The revision the opening reads start from: that one, or the one the app asked for itself
  // (an account opened before its session check answered, or an older server).
  const [openingRevision, setOpeningRevision] = useState(startRevision);
  // Where each of Home's reads stands, so nothing unknown is shown as a zero or as empty.
  const [homeReads, setHomeReads] = useState(HOME_READS_WAITING);
  /** The same, from the moment it is decided; a transition shows it a little later. */
  const homeReadsRef = useRef(homeReads);
  const markHomeReads = (state: HomeReadState, ...names: TrainingRead[]) => {
    const next = withHomeReads(homeReadsRef.current, state, ...names);
    if (next === homeReadsRef.current) return;
    homeReadsRef.current = next;
    setHomeReads((current) => withHomeReads(current, state, ...names));
  };
  const [homeWait, setHomeWait] = useState<HomeWait>('opening');
  const awaitingReads = loading || TRAINING_READS.some((read) => homeReads[read] === 'waiting');
  useEffect(() => {
    if (!awaitingReads || homeWait === 'slow') return;
    const timer = window.setTimeout(() => setHomeWait('slow'), STILL_LOADING_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [awaitingReads, homeWait]);
  /** The first load is under way, so the screens behind it wait. A slow one holds nothing up. */
  const stillOpening = loading && homeWait === 'opening';
  /** Home has no figures at all yet, and still expects them shortly. */
  const homeUnknown =
    dashboard === null && homeReads.dashboard === 'waiting' && homeWait === 'opening';
  /** All of Home's reads are on screen; until then its zeros are not to be believed. */
  const homeKnown = SCREEN_READS.dashboard.every((read) => homeReads[read] === 'shown');
  /** Settles once this device's saved copies are on screen, or there turn out to be none. */
  const savedCopiesRef = useRef<Promise<unknown>>(Promise.resolve());
  /** Ends the opening, once a refresh has run its course. */
  const openingOverRef = useRef<(() => void) | null>(null);
  /** What the server has answered this visit; this device's saved copies never replace it. */
  const answeredRef = useRef({
    exercises: false,
    workouts: false,
    records: false,
    checkIns: false,
  });
  /** Set once the first refresh has finished, so background loads for hidden screens can follow. */
  const [startupRefreshed, setStartupRefreshed] = useState(false);
  // Body's goals and measurements are its own reads; have them ready before Body opens.
  useBodyScreenPrefetch({ homeShown: !loading, openingDone: startupRefreshed, dataRevision });
  /**
   * True once Home's figures are known to be current: the server has answered this visit, or it
   * confirmed that nothing changed since this device saved them today. Until then Home can show
   * an older copy, so nothing is started or recorded from it.
   */
  const [homeConfirmed, setHomeConfirmed] = useState(false);
  /** The server's answers for the dashboard and the workouts are in, or could not be had. */
  const [planRead, setPlanRead] = useState(false);
  // A planned workout keeps the sets it opens with, so it waits for the two reads they come from,
  // however slow, and again when one is tried again. Once an opening is slow it waits for no other.
  const startsReady =
    homeReads.dashboard !== 'waiting' &&
    homeReads.workouts !== 'waiting' &&
    (homeConfirmed || (planRead && homeWait !== 'opening'));
  const startsReadyRef = useRef(startsReady);
  startsReadyRef.current = startsReady;
  /** A start chosen before Home's figures were confirmed. It runs once they are. */
  const waitingStartRef = useRef<WaitingStart | null>(null);
  /** The saved workout that a waiting start repeats: its button says so. */
  const [startingWorkoutId, setStartingWorkoutId] = useState<string | null>(null);
  // Reads nothing on Home needs (an administrator's counts) follow the opening refresh.
  useEffect(() => {
    setOpeningSettled(startupRefreshed);
    return () => setOpeningSettled(false);
  }, [startupRefreshed]);
  /** Counts exercise changes made here, so a read that began before one cannot undo it. */
  const exerciseEditsRef = useRef(0);
  const exerciseLibrary = useExerciseLibrary(
    exercises,
    dataRevision ?? openingRevision,
    // From the moment the revision is known, beside the opening reads; without one, after them.
    openingRevision !== null || startupRefreshed,
    exerciseCatalogue.loaded,
  );
  const { show: showToast, dismiss: dismissToast, active: toastActive } = useToast();
  const [backgroundActivities, setBackgroundActivities] = useState<BackgroundActivity[]>([]);
  const [editingWorkoutSaving, setWorkoutSaving] = useState(false);
  const editingWorkoutSavingRef = useRef(editingWorkoutSaving);
  editingWorkoutSavingRef.current = editingWorkoutSaving;
  // Comments written offline send once Relay answers, from any screen.
  usePendingCommentSender(user?.id ?? null);
  const finishedQueue = useFinishedWorkoutQueue(user?.id ?? null, (saved, resumedId, queued) =>
    completeWorkoutSave(saved, false, resumedId, queued),
  );
  const conflictPrompt = useWorkoutConflictPrompt();
  const workoutSaving = editingWorkoutSaving || finishedQueue.saving;
  // The finished pop-up's workout while it waits to reach the server.
  const finishedWaiting =
    finishSummary &&
    finishedQueue.items.find(({ pendingSave }) =>
      finishSummaryIsFor(finishSummary, {
        id: pendingSave.workoutId,
        client_session_id: pendingSave.payload.client_session_id,
      }),
    );
  // The same workout once it has saved, for View workout, Share and Resume workout.
  const finishedSaved =
    finishSummary && !finishedWaiting
      ? workouts.find((workout) => finishSummaryIsFor(finishSummary, workout))
      : undefined;
  // Finished workouts wait in their own queue, so only saving an edit stops a new workout.
  const workoutSaveBlocked = editingWorkoutSaving;
  /** A start that takes the place of a saved workout's editor once that has nothing left to do. */
  const [heldStart, setHeldStart] = useState<{ run: () => void } | null>(null);
  const heldStartRef = useRef(heldStart);
  heldStartRef.current = heldStart;
  // Finished workouts show straight away from this device's copy while they sync. One the server
  // refused waits for review instead, so it is not presented as saved.
  const finishedPreviews = useMemo(
    () =>
      waitingWorkoutPreviews(
        finishedQueue.items,
        finishedQueue.refusals,
        exercises,
        workoutTypes.types,
      ),
    [exercises, finishedQueue.items, finishedQueue.refusals, workoutTypes.types],
  );
  const syncingWorkoutIds = useMemo(
    () => finishedPreviews.map((preview) => preview.workout.id),
    [finishedPreviews],
  );
  // A workout still syncing, or with changes waiting to sync, cannot be edited or deleted yet.
  const queuedIds = useMemo(() => queuedWorkoutIds(finishedQueue.items), [finishedQueue.items]);
  /** Reports and refuses changes to a workout whose save has not reached the server yet. */
  const blockedWhileSyncing = (id: string) => {
    if (!workoutBlockedWhileSyncing(id, queuedIds)) return false;
    showToast({ message: WORKOUT_SYNCING_MESSAGE, variant: 'warning' });
    return true;
  };
  // After each save, its on-device figures stay until the server's own dashboard replaces them.
  // This device's saved copy does not: it can be older than the save.
  const awaitingDashboard = confirmedSaves.uncounted;
  // Records from one cardio session are named as they are in the logger, with its share card.
  const cardioCelebration = useMemo(
    () => cardioSessionCelebration(completionRecords, workouts),
    [completionRecords, workouts],
  );
  // A deleted workout disappears at once and is removed once its Undo has passed.
  const workoutDeletion = useDeferredDelete(commitWorkoutDelete);
  const deletingWorkout = workoutDeletion.pending;
  const deletingWorkoutId = deletingWorkout?.id ?? null;
  const shownWorkouts = useMemo(
    () =>
      workoutsWithPreviews(workouts, finishedPreviews).filter(
        (workout) => workout.id !== deletingWorkoutId,
      ),
    [deletingWorkoutId, finishedPreviews, workouts],
  );
  const cardioPreferences = useSavedCardioPreferences(
    [...awaitingDashboard, ...finishedPreviews].some(
      ({ isNew, workout }) =>
        isNew && workout.movements.some((movement) => movement.exercise.kind === 'cardio'),
    ),
  );
  const savedDashboard = useMemo(() => {
    if (!dashboard) return dashboard;
    return dashboardWithPreviews(
      dashboard,
      [...awaitingDashboard, ...finishedPreviews],
      workoutTypes.types,
      localDate(),
      cardioPreferences,
    );
  }, [awaitingDashboard, cardioPreferences, dashboard, finishedPreviews, workoutTypes.types]);
  // Up next is as the server last sent it, so a workout done since is not offered again.
  const upNextDoneFor = (recommendation: WorkoutRecommendation | null) =>
    dashboard &&
    upNextDone({
      recommendation,
      dashboard,
      uncounted: [...awaitingDashboard, ...finishedPreviews],
      workouts: shownWorkouts,
      today: localDate(),
    });
  const homeUpNextDone = upNextDoneFor(upNext.recommendation);
  const startMenuUpNextDone = upNextDoneFor(startMenuUpNext.recommendation);
  const finishedMuscleSources = useMemo(
    () =>
      finishedMuscleSourcesFor(
        awaitingDashboard.flatMap(({ finished, workout }) =>
          finished ? [{ id: workout.id, finished }] : [],
        ),
        finishedQueue.items,
        finishedQueue.refusals,
      ),
    [awaitingDashboard, finishedQueue.items, finishedQueue.refusals],
  );
  // Like the lists, without the workout that can still be brought back with Undo.
  const shownDashboard = useMemo(
    () =>
      savedDashboard && deletingWorkout
        ? dashboardWithoutWorkout(savedDashboard, deletingWorkout)
        : savedDashboard,
    [deletingWorkout, savedDashboard],
  );
  const muscleSets = useLiveMuscleSets(dashboard, exercises, workouts, finishedMuscleSources);
  const reviewMuscleWeeks = useMemo(() => {
    const current = muscleSets.weeklySets ?? dashboard?.weekly_sets;
    return current
      ? [current, ...(muscleSets.history ?? dashboard?.weekly_sets_history ?? [])]
      : [];
  }, [dashboard?.weekly_sets, dashboard?.weekly_sets_history, muscleSets]);
  // Cancel this browser's legacy elapsed-time reminder; the server tracks shared activity.
  useActiveWorkoutReminder(null);
  const workoutSync = useActiveWorkoutSync(user?.id ?? null);
  const showTrainErrorToast = useCallback(
    (message: string) => showToast({ message, variant: 'error' }),
    [showToast],
  );
  const [trainSheetOpen, setTrainSheetOpen] = useState(false);
  const trainTogether = useTrainTogether(user?.id ?? null, showToast, {
    confirmed: sessionConfirmed,
    onErrorNotice: showTrainErrorToast,
    onPartnerRetired: (partnerId) =>
      setActivePartnerId((current) => (current === partnerId ? null : current)),
    // The logger shows who joined, so the code sheet gets out of its way, as in the app.
    // Reopening it makes another code.
    onPartnerJoined: () => setTrainSheetOpen(false),
  });
  const trainPalettes = usePartnerPalettes(Math.max(trainTogether.partners.length, 1));
  const [trainStartPartnerId, setTrainStartPartnerId] = useState<string | null>(null);
  const [activePartnerId, setActivePartnerId] = useState<string | null>(null);
  const [trainInviteTick, setTrainInviteTick] = useState(0);
  // A session joined over an unfinished edit opens once that edit is saved or discarded.
  const [trainJoinWaiting, setTrainJoinWaiting] = useState(false);
  const trainJoinWaitingRef = useRef(trainJoinWaiting);
  trainJoinWaitingRef.current = trainJoinWaiting;
  /** The code of the session that waits, which has no use left when it is opened again. */
  const waitingTrainTokenRef = useRef<string | null>(null);
  const trainSessionRef = useRef(trainTogether.session);
  trainSessionRef.current = trainTogether.session;
  const trainMountedRef = useRef(true);
  const trainUserIdRef = useRef<string | null>(user?.id ?? null);
  trainUserIdRef.current = user?.id ?? null;
  const activeWorkoutStartedAtRef = useRef<number | null>(activeWorkoutStartedAt);
  activeWorkoutStartedAtRef.current = activeWorkoutStartedAt;
  const leavingTrainSessionRef = useRef(false);
  const lastPartnerFocusIdRef = useRef<string | null>(null);
  const prevActivePartnerIdRef = useRef<string | null>(null);
  const trainActionToastOpenRef = useRef(false);
  /** What a joined session waits for: the save on its way, or the person's own choice. */
  const trainJoinWaits = (session: TrainSession | null, saving: boolean) =>
    joinWaitsForEditNotice(sessionPartners(session).map(memberName), saving);
  const showTrainJoinWaits = (session: TrainSession | null, saving: boolean) =>
    showToast({ message: trainJoinWaits(session, saving), duration: 'important' });
  const completeTrainJoin = ({ session }: TrainTogetherRead, token: string) => {
    const saving = editingWorkoutSavingRef.current;
    if (!saving && !unsavedEditRef.current && !popupOverEdit()) {
      openTrainSession(session);
      return;
    }
    // Opening the session closes the editor, and would drop what was typed there.
    setTrainJoinWaiting(true);
    waitingTrainTokenRef.current = token;
    showTrainJoinWaits(session, saving);
    // A save that failed after they left the editor: its changes and the error are shown again.
    if (!saving) setTab('log');
  };
  const openTrainSession = (session: TrainSession | null) => {
    const joinedPartners = sessionPartners(session);
    const currentDraft = readActiveWorkoutDraft();
    const hasLiveWorkout =
      activeWorkoutStartedAtRef.current !== null ||
      Boolean(currentDraft && !currentDraft.pendingSave);
    if (hasLiveWorkout) {
      setEditingWorkout(null);
      openUninvited(resumeLiveWorkout);
    } else if (joinedPartners.length > 0) {
      const withWorkout = joinedPartners.find((p) => p.workout !== null) ?? joinedPartners[0];
      setTrainStartPartnerId(withWorkout.user_id);
    }
  };
  const openTrainSheet = useCallback(() => setTrainSheetOpen(true), []);
  const leaveTrainSession = useCallback(async (): Promise<boolean> => {
    if (leavingTrainSessionRef.current) return false;
    leavingTrainSessionRef.current = true;
    try {
      await trainTogether.leave();
      setActivePartnerId(null);
      return true;
    } catch {
      if (trainMountedRef.current) {
        showToast({
          message: leaveFailedNotice,
          variant: 'error',
        });
      }
      return false;
    } finally {
      leavingTrainSessionRef.current = false;
    }
  }, [showToast, trainTogether]);
  const handleLeaveTrainSession = useCallback(() => {
    void leaveTrainSession();
  }, [leaveTrainSession]);
  useEffect(() => {
    trainMountedRef.current = true;
    return () => {
      trainMountedRef.current = false;
      if (trainActionToastOpenRef.current) {
        trainActionToastOpenRef.current = false;
        dismissToast();
      }
    };
  }, [dismissToast]);
  useEffect(() => {
    if (trainActionToastOpenRef.current) {
      trainActionToastOpenRef.current = false;
      dismissToast();
    }
  }, [user?.id, dismissToast]);
  const [syncConflictDismissed, setSyncConflictDismissed] = useState(false);
  useEffect(() => {
    const remoteWorkout = () => {
      const draft = readActiveWorkoutDraft();
      setActiveWorkoutStartedAt(draft?.startedAt ?? null);
      setResumingWorkoutId(draft?.resumingWorkoutId ?? null);
    };
    window.addEventListener(REMOTE_WORKOUT_APPLIED, remoteWorkout);
    return () => window.removeEventListener(REMOTE_WORKOUT_APPLIED, remoteWorkout);
  }, []);
  useEffect(() => {
    if (!workoutSync.conflict) setSyncConflictDismissed(false);
  }, [workoutSync.conflict]);
  const readWorkouts = async () => {
    const accountScope = captureAccountCacheScope();
    const windowStart = historyStartRef.current;
    const { revision } = await api.workoutRevision();
    const answer = await api.listWorkouts(windowStart, revision);
    if (!accountScope.isCurrent() || isSavedCopy(answer)) return;
    setWorkouts((current) => [
      ...answer,
      ...keepLoadedBefore(current, windowStart, historyStartRef.current),
    ]);
  };
  const syncQuestion = useWorkoutSyncQuestion(
    workoutSync.conflict,
    workouts,
    startupRefreshed,
    readWorkouts,
  );
  useEffect(() => {
    // A URL (including an old phone notification) is navigation, never a Start action.
    if (tab !== 'log' || editingWorkout || activeWorkoutStartedAt !== null || heldStartRef.current)
      return;
    navigationActionRef.current = 'replace';
    setTabState('dashboard');
  }, [activeWorkoutStartedAt, editingWorkout, tab]);
  useEffect(() => {
    if (!trainJoinWaiting) return;
    if (editingWorkout && trainTogether.session) {
      // Left with nothing to save any more: that editor closes, and the session opens.
      if (tab !== 'log' && !editingWorkoutSaving && !unsavedEditRef.current)
        setEditingWorkout(null);
      return;
    }
    setTrainJoinWaiting(false);
    // The session may have ended while it waited.
    if (trainTogether.session) openTrainSession(trainTogether.session);
    // Only the edit closing or the session ending matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingWorkout, editingWorkoutSaving, tab, trainJoinWaiting, trainTogether.session]);
  useEffect(() => {
    if (!trainJoinWaiting || !popupOverEdit()) return;
    // Closed without changing the edit, the popup was all the session waited for.
    return onPopupsClosed(() => {
      if (!editingWorkoutSavingRef.current && !unsavedEditRef.current) setEditingWorkout(null);
    });
  }, [trainJoinWaiting]);
  useEffect(() => {
    if (activeWorkoutStartedAt === null) return;
    const reconcileDraft = () => {
      const draft = readActiveWorkoutDraft();
      if (draft?.startedAt === activeWorkoutStartedAt) return;
      // Another tab finished, discarded or replaced this session. Do not erase its new draft.
      setActiveWorkoutStartedAt(null);
      setResumingWorkoutId(null);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === ACTIVE_WORKOUT_DRAFT_KEY || event.key === null) reconcileDraft();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [activeWorkoutStartedAt]);
  useEffect(() => {
    if (loading || activeWorkoutStartedAt === null) return;
    const expireEmptyDraft = () => {
      const draft = readActiveWorkoutDraft();
      if (draft?.startedAt !== activeWorkoutStartedAt || !isExpiredEmptyWorkoutDraft(draft)) return;
      clearActiveWorkoutDraft();
      setActiveWorkoutStartedAt(null);
      setResumingWorkoutId(null);
      showToast('Your inactive empty workout was cleared.');
    };
    expireEmptyDraft();
    const interval = window.setInterval(expireEmptyDraft, 30_000);
    window.addEventListener('focus', expireEmptyDraft);
    document.addEventListener('visibilitychange', expireEmptyDraft);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', expireEmptyDraft);
      document.removeEventListener('visibilitychange', expireEmptyDraft);
    };
  }, [activeWorkoutStartedAt, loading, showToast]);
  useEffect(() => {
    // Accounts without upload access never reach the video screen, even from an old #videos link.
    if (tab !== 'videos' || videosAllowed) return;
    navigationActionRef.current = 'replace';
    setTabState('dashboard');
  }, [tab, videosAllowed]);
  useEffect(() => {
    // A reloaded #shared-profile link has no profile to show, so it opens Friends instead.
    if (tab !== 'shared-profile' || sharedProfile) return;
    navigationActionRef.current = 'replace';
    setTabState('profile');
  }, [tab, sharedProfile]);
  useEffect(() => {
    // Only administrators can open the admin console, even from an old #admin link.
    if (tab !== 'admin' || isAdmin) return;
    navigationActionRef.current = 'replace';
    setTabState('settings');
  }, [tab, isAdmin]);
  useEffect(() => {
    if (loading || activeWorkoutStartedAt === null) return;
    const draft = readActiveWorkoutDraft();
    if (!draft || !workouts.some((workout) => savedWorkoutMatchesOldDraft(draft, workout))) return;
    clearActiveWorkoutDraft();
    setActiveWorkoutStartedAt(null);
    setResumingWorkoutId(null);
    if (tab === 'log') {
      navigationActionRef.current = 'replace';
      setTabState('dashboard');
    }
  }, [activeWorkoutStartedAt, loading, tab, workouts]);
  const activeWorkoutDate =
    activeWorkoutStartedAt === null
      ? null
      : (readActiveWorkoutDraft()?.workoutDate ?? workoutStartDate);
  const resumingWorkout = resumingWorkoutId
    ? (workouts.find((workout) => workout.id === resumingWorkoutId) ?? null)
    : null;
  const activeDraft = editingWorkout ? null : readActiveWorkoutDraft();
  const liveLoggerSession = useRef<LoggerSession | null>(null);
  if (activeWorkoutStartedAt === null) liveLoggerSession.current = null;
  else if (!editingWorkout)
    liveLoggerSession.current = nextLoggerSession(
      liveLoggerSession.current,
      String(activeWorkoutStartedAt),
      activeDraft?.clientSessionId,
    );
  const restoredDraftMovements = activeDraft
    ? restoreWorkoutDraftMovements(activeDraft.movements, exercises)
    : [];
  const workoutCatalogueReady = exerciseCatalogue.loaded && restoredDraftMovements !== null;
  const todayMeasurement = measurements.find(
    (measurement) => measurement.measurement_date === localDate(),
  );
  const backgroundActivityLabel =
    backgroundActivities.length > 0
      ? backgroundActivities[backgroundActivities.length - 1].label
      : null;
  const canNavigateBack = tab !== 'dashboard' || home.editing;

  const setTab = useCallback(
    (nextTab: AppTab, how: ShowPlace = 'open') => {
      if (nextTab === currentTabRef.current) return;
      // A workout that was waiting for Home, say, opens once the split's changes are discarded.
      if (splitEditGuardRef.current?.(() => setTab(nextTab, how))) return;
      const { index, home: homeIndex, view } = appHistory.entry;
      const under = view === POPUP_VIEW ? homeIndex : index;
      scrollPositionsRef.current.set(under ?? index, window.scrollY);
      if (isMainTabScreen(currentTabRef.current))
        tabScrollRef.current.set(tabScrollKey(currentTabRef.current), window.scrollY);
      navigationActionRef.current = how;
      setNavDirection('forward');
      setTabState(nextTab);
    },
    [appHistory],
  );
  // Back does not replay the guide's screens, just as it does not replay the tabs.
  const openGuideScreen = useCallback((next: AppTab) => setTab(next, 'tab'), [setTab]);
  useEffect(() => {
    // An invite link opened in an already-open app only changes the address's hash.
    const onHashChange = () => {
      const id = captureFriendInvite();
      if (id) setFriendInvite(id);
    };
    // A code scanned inside the app has already stored its invite.
    const onScanned = () => setFriendInvite(pendingFriendInvite());
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener(FRIEND_INVITE_EVENT, onScanned);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener(FRIEND_INVITE_EVENT, onScanned);
    };
  }, []);
  useEffect(() => {
    const onTrainHash = () => {
      const token = captureTrainInvite();
      if (token) setTrainInviteTick((n) => n + 1);
    };
    const onTrainScanned = () => {
      if (pendingTrainInvite()) setTrainInviteTick((n) => n + 1);
    };
    window.addEventListener('hashchange', onTrainHash);
    window.addEventListener(TRAIN_INVITE_EVENT, onTrainScanned);
    return () => {
      window.removeEventListener('hashchange', onTrainHash);
      window.removeEventListener(TRAIN_INVITE_EVENT, onTrainScanned);
    };
  }, []);
  useEffect(() => {
    const prev = prevActivePartnerIdRef.current;
    prevActivePartnerIdRef.current = activePartnerId;
    if (activePartnerId) {
      lastPartnerFocusIdRef.current = activePartnerId;
      return;
    }
    if (!prev) return;
    const targetId = lastPartnerFocusIdRef.current;
    window.requestAnimationFrame(() => {
      const partnerBtn = targetId
        ? ([...document.querySelectorAll<HTMLButtonElement>('[data-tt-log-for]')].find(
            (button) => button.dataset.ttLogFor === targetId,
          ) ?? null)
        : null;
      const fallback = document.querySelector<HTMLButtonElement>(
        '.live-workout-header .live-workout-options, .live-workout-header .workout-sheet-grab',
      );
      (partnerBtn ?? fallback)?.focus({ preventScroll: true });
    });
  }, [activePartnerId]);
  useEffect(() => {
    if (!activePartnerId) return;
    const stillActive = trainTogether.partners.some(
      (partner) => partner.user_id === activePartnerId && partner.workout !== null,
    );
    if (!stillActive) setActivePartnerId(null);
  }, [activePartnerId, trainTogether.partners]);
  useEffect(() => {
    if (!user || !sessionConfirmed || !pendingTrainInvite()) return;
    const ownerUserId = user.id;
    const accountScope = captureAccountCacheScope();
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled || !trainMountedRef.current || trainUserIdRef.current !== ownerUserId) return;
      const token = takePendingTrainInvite();
      if (!token || !claimTrainInviteToken(token)) return;
      void trainTogether
        .join(token)
        .then((joined) => {
          if (!joined || !trainMountedRef.current || trainUserIdRef.current !== ownerUserId) return;
          completeTrainJoin(joined, token);
        })
        .catch((reason: unknown) => {
          if (!trainMountedRef.current || trainUserIdRef.current !== ownerUserId) return;
          if (trainJoinWaitingRef.current && token === waitingTrainTokenRef.current) {
            // They are in already: say what the session waits for, not that its code is used up.
            showTrainJoinWaits(trainSessionRef.current, editingWorkoutSavingRef.current);
            return;
          }
          if (
            reason instanceof ApiError &&
            reason.code === TRAIN_ERRORS.notFriends &&
            reason.member
          ) {
            const target = reason.member;
            trainActionToastOpenRef.current = true;
            showToast({
              message: reason.message,
              variant: 'error',
              duration: 'important',
              onDismiss: () => {
                trainActionToastOpenRef.current = false;
              },
              onTimeout: () => {
                trainActionToastOpenRef.current = false;
              },
              action: {
                label: 'Add friend',
                run: async () => {
                  if (
                    !trainMountedRef.current ||
                    trainUserIdRef.current !== ownerUserId ||
                    !accountScope.isCurrent()
                  ) {
                    trainActionToastOpenRef.current = false;
                    dismissToast();
                    return;
                  }
                  try {
                    const res = await api.sharing.addFriend(target.user_id);
                    if (!trainMountedRef.current || trainUserIdRef.current !== ownerUserId) return;
                    trainActionToastOpenRef.current = false;
                    showToast(
                      res.status === 'friends'
                        ? `Added ${target.name} as a friend`
                        : friendRequestSentNotice(target.name),
                    );
                  } catch (err) {
                    if (!trainMountedRef.current || trainUserIdRef.current !== ownerUserId) return;
                    trainActionToastOpenRef.current = false;
                    showToast({
                      message:
                        err instanceof Error ? err.message : 'Could not send friend request.',
                      variant: 'error',
                    });
                  }
                },
              },
            });
            return;
          }
          showToast({
            message: reason instanceof Error ? reason.message : 'Could not join this session.',
            variant: 'error',
          });
        })
        .finally(() => {
          releaseTrainInviteToken(token);
        });
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, sessionConfirmed, trainInviteTick]);
  // A notification opens the reacted or commented workout in Social's feed.
  useEffect(() => onWorkoutFocusRequested(() => setTab('social')), [setTab]);
  // A person named in a notification opens their shared profile.
  useEffect(() => onSharedProfileRequested(openSharedProfile));
  // An admin's password reset notification opens that account in the admin console.
  useEffect(
    () => onAdminAccountFocusRequested(() => (isAdmin ? setTab('admin') : undefined)),
    [isAdmin, setTab],
  );
  useEffect(() => {
    // A tapped password reset phone alert opens the console at the account it is about.
    const userId = takeAdminAccountFromUrl();
    if (userId && isAdmin) requestAdminAccountFocus(userId);
  }, [isAdmin]);
  useEffect(() => {
    // A friend QR code opens the inviter's profile, which sends them a friend request.
    if (!friendInvite || !user) return;
    clearFriendInvite();
    setFriendInvite(null);
    if (friendInvite === user.id) {
      setTab('profile');
      return;
    }
    setSharedProfile((current) => ({
      id: friendInvite,
      name: 'Friend invite',
      opened: (current?.opened ?? 0) + 1,
      invite: true,
    }));
    setTab('shared-profile');
  }, [friendInvite, user, setTab]);

  /** Settings at one of its pages, or at the list of them. */
  const selectSettingsGroup = useCallback((group: SettingsGroupId | null) => {
    viewsRef.current.settings = group ?? undefined;
    setSettingsGroup(group);
  }, []);

  /** Training's Exercises at one's page, or at the list of them. */
  const showExercise = useCallback((id: string | null, onScreen: boolean) => {
    viewsRef.current.progress = id ?? undefined;
    setHistoryExerciseId(id);
    showExerciseRef.current?.(id, onScreen);
  }, []);

  const noteExerciseShown = useCallback((id: string | null) => {
    viewsRef.current.progress = id ?? undefined;
  }, []);

  /**
   * The tab bar. Switching between main screens adds no history entry, so Back does not replay
   * every tab but goes to Home, and each screen comes back where it was left. Tapping the current
   * tab returns to its top, out of a member's profile or an exercise's detail first.
   */
  function selectMainTab(nextMain: MainTab) {
    const current = currentTabRef.current;
    if (mainTabFor(current) === nextMain) {
      if (current === 'shared-profile') {
        setTab('social', 'tab');
        return;
      }
      if (current === 'progress') closePage();
      // A second tap can arrive while a different tab is still being prepared.
      setTabState(current);
      restoreScrollRef.current = null;
      setTabRootRequest((request) => request + 1);
      window.scrollTo({ top: 0, behavior: motionReduced() ? 'auto' : 'smooth' });
      return;
    }
    const next =
      nextMain === 'training'
        ? lastHistorySection === 'history'
          ? 'training'
          : lastHistorySection
        : nextMain;
    restoreScrollRef.current = tabScrollRef.current.get(tabScrollKey(next)) ?? 0;
    // An exercise left open is shown again, but the tab bar led here, not where it was opened.
    if (next === 'progress') setExerciseOpener(undefined);
    // A tab tap should reveal cached content in the click update, ahead of background refreshes.
    setTab(next, 'tab');
  }

  function navigateBack() {
    if (tab === 'log') {
      // Unsaved changes to a saved workout are only thrown away once confirmed.
      if (editingWorkout && workoutEditGuardRef.current?.()) return;
      if (!editingWorkoutSaving) {
        setEditingWorkout(null);
        // A session joined over this edit opens in its place.
        if (trainJoinWaiting) return;
      }
      if (!appHistory.back()) setTab(editingWorkout ? 'history' : 'dashboard', 'replace');
      return;
    }
    if (appHistory.back()) return;
    if (appHistory.entry.view !== undefined) closePage();
    else setTab('dashboard', 'replace');
  }

  /**
   * Puts an exercise's or a settings page in the history, so that Back closes it. One opened from
   * another takes its place there: Back goes to the list of them.
   */
  const openPage = useCallback(
    (screen: 'progress' | 'settings', view: string, inPlace = false) => {
      const how = inPlace || viewsRef.current[screen] !== undefined ? 'replace' : 'open';
      if (screen === 'progress') viewsRef.current.progress = view;
      else selectSettingsGroup(view as SettingsGroupId);
      if (currentTabRef.current !== screen) {
        setTab(screen);
        return;
      }
      scrollPositionsRef.current.set(appHistory.entry.index, window.scrollY);
      appHistory.show({ tab: screen, view }, how);
    },
    [appHistory, selectSettingsGroup, setTab],
  );

  // Settings asks for a page in effects, so this must not change from render to render.
  const openSettingsPage = useCallback(
    (group: SettingsGroupId, inPlace?: boolean) => {
      if (group !== viewsRef.current.settings) openPage('settings', group, inPlace);
    },
    [openPage],
  );

  /** Closes the exercise or settings page now open, back to the list it belongs to. */
  const closePage = useCallback(() => {
    const { view, from } = appHistory.entry;
    const screen = currentTabRef.current;
    if (view !== undefined && from === screen && appHistory.back()) return;
    if (screen === 'settings') selectSettingsGroup(null);
    else showExercise(null, true);
    appHistory.show({ tab: screen }, 'replace');
  }, [appHistory, selectSettingsGroup, showExercise]);

  /** The arrow over an exercise: back to where it was opened. */
  const leaveExercise = useCallback(() => {
    const { view, from } = appHistory.entry;
    if (view === undefined || from === undefined || !appHistory.back()) closePage();
  }, [appHistory, closePage]);

  function resumeLiveWorkout() {
    setWorkoutResumeRequest((request) => request + 1);
    setTab('log');
    window.requestAnimationFrame(() => {
      document
        .querySelector<HTMLButtonElement>(
          '.workout-browser [data-workout-session]:not([hidden]) .workout-sheet-grab, .workout-browser [data-workout-session]:not([hidden]) .overlay-header-back',
        )
        ?.focus({ preventScroll: true });
    });
  }

  function beginBackgroundActivity(label: string): () => void {
    const id = ++backgroundActivityIdRef.current;
    setBackgroundActivities((current) => [...current, { id, label }]);
    let finished = false;
    return () => {
      if (finished) return;
      finished = true;
      setBackgroundActivities((current) => current.filter((activity) => activity.id !== id));
    };
  }

  async function withBackgroundActivity<T>(label: string, operation: () => Promise<T>): Promise<T> {
    const finish = beginBackgroundActivity(label);
    try {
      return await operation();
    } finally {
      finish();
    }
  }

  /** Reads the summary of everything before `windowStart`. False when it could not be used. */
  function loadHistoryBaselines(windowStart: string, current = () => true): Promise<boolean> {
    const read = api
      .exerciseHistoryBaselines(windowStart)
      .then(
        (baselines) => {
          if (!current()) return false;
          setHistoryBaselines({
            before: windowStart,
            byExercise: new Map(baselines.map((baseline) => [baseline.exercise_id, baseline])),
          });
          return true;
        },
        () => false,
      )
      .finally(() => {
        if (baselinesReadRef.current === read) baselinesReadRef.current = null;
      });
    baselinesReadRef.current = read;
    return read;
  }

  async function refreshData({
    silent = false,
    manual = false,
    activityLabel = trainingDataActivityLabel('startup'),
    knownRevision = null,
    onRevision,
    opening = false,
  }: {
    silent?: boolean;
    manual?: boolean;
    activityLabel?: string | null;
    /** A revision the server already reported, such as a save's, so the reads start at once. */
    knownRevision?: string | null;
    /** Told the revision the reads start from, as soon as it is known. */
    onRevision?: (revision: string) => void;
    /** The app's opening: Home's reads with labelled copies start alongside the revision. */
    opening?: boolean;
  } = {}) {
    const generation = ++refreshGenerationRef.current;
    const cacheScope = captureAccountCacheScope();
    const current = () => generation === refreshGenerationRef.current && cacheScope.isCurrent();
    // A read that failed has nothing more to wait for. This device's copies come first, so a
    // server that fails at once does not flash a problem they are about to answer.
    const readFailed = (read: TrainingRead) => (reason: unknown) => {
      void savedCopiesRef.current.then(() => {
        if (current()) markHomeReads('failed', read);
      });
      throw reason;
    };
    const refresh = async () => {
      const early =
        opening && !knownRevision ? api.startOpeningReads(historyStartRef.current) : null;
      const editsAtStart = exerciseEditsRef.current;
      // Read before the data: a change during this refresh must trigger another pass. A save's
      // revision already precedes these reads, so they start without asking again. Offline,
      // there is no revision to confirm and saved copies answer the reads straight away.
      // A pull must try the server first even while the screen is using saved copies.
      const revision =
        isUsingSavedData() && !manual
          ? null
          : knownRevision
            ? { revision: knownRevision }
            : await api.workoutRevision().catch(() => null);
      if (!current()) return;
      if (revision) onRevision?.(revision.revision);
      const windowStart = historyStartRef.current;
      if (onRevision) {
        await showFirstDashboard(windowStart, (preview) => {
          if (!current()) return;
          startTransition(() => {
            setDashboard((previous) => previous ?? preview);
            markHomeReads('shown', 'dashboard');
          });
        });
        if (!current()) return;
      }
      const dashboardRequestDate = localDate();
      const target: RefreshTarget = {
        revision: revision?.revision ?? null,
        date: dashboardRequestDate,
        windowStart,
      };
      // A quiet retry of a refresh the server only partly answered asks for what is still owed.
      // The workout list is always read: at a revision this device already holds it answers
      // from the device, and what follows a full answer needs the list.
      const wanted = new Set<TrainingRead>(
        silent
          ? [...readsToRequest(unansweredRefreshRef.current, target), 'workouts']
          : TRAINING_READS,
      );
      // The reads the server itself answered. A failed read, one answered from this device's
      // saved copy, and an answer older than a change made here meanwhile are all left out.
      const answered = new Set<TrainingRead>();
      const fromServer = (read: TrainingRead, answer: unknown) => {
        if (!isSavedCopy(answer)) answered.add(read);
      };
      const when = <T,>(read: TrainingRead, start: () => Promise<T>): Promise<T | void> =>
        wanted.has(read) ? start() : Promise.resolve();
      // An exercise changed here since the early read began is read again, like any later read.
      const takeEarly = <T,>(read: OpeningRead, load: () => Promise<T>): Promise<T> =>
        early && (read !== 'exercises' || exerciseEditsRef.current === editsAtStart)
          ? early.take(read, target.revision, windowStart, load)
          : load();
      const exerciseEditsBefore = exerciseEditsRef.current;
      let loadedWorkouts: TrackedWorkout[] = [];
      const reading = [
        when('dashboard', () =>
          takeEarly('dashboard', () => api.dashboard(windowStart)).then((nextDashboard) => {
            if (!current()) return;
            fromServer('dashboard', nextDashboard);
            dashboardDateRef.current = dashboardRequestDate;
            const show = () => {
              if (!isSavedCopy(nextDashboard))
                confirmedSaves.serverAnswered('dashboard', generation);
              setDashboard((current) => {
                const olderDays = keepLoadedBefore(
                  current?.heatmap ?? [],
                  windowStart,
                  historyStartRef.current,
                );
                return olderDays.length
                  ? { ...nextDashboard, heatmap: [...olderDays, ...nextDashboard.heatmap] }
                  : nextDashboard;
              });
              markHomeReads('shown', 'dashboard');
            };
            // Home's first figures show at once; later ones never interrupt someone using it.
            if (homeReadsRef.current.dashboard === 'shown') startTransition(show);
            else show();
            if (hasOlderHistory(windowStart, nextDashboard.history)) {
              // Logging compares sets with older history; its summary loads off the startup path.
              void loadHistoryBaselines(windowStart, current);
            } else setHistoryBaselines(null);
          }, readFailed('dashboard')),
        ),
        when('exercises', () =>
          takeEarly('exercises', () => api.listExercises())
            .then((nextExercises) => {
              if (!current()) return;
              // An exercise was added or changed here after this read began. Its answer may not
              // include that, so keep the list on screen and let the next check read it again.
              if (exerciseEditsRef.current !== exerciseEditsBefore) return;
              fromServer('exercises', nextExercises);
              answeredRef.current.exercises = true;
              // Publish readiness with the actual catalogue, so an urgent loading update cannot
              // mount the logger against an empty or partial list and overwrite its stored draft.
              setExerciseCatalogue({ exercises: nextExercises, loaded: true, error: null });
              markHomeReads('shown', 'exercises');
            })
            .catch((reason: unknown) => {
              if (!current()) return;
              setExerciseCatalogue((current) => ({
                ...current,
                error: reason instanceof Error ? reason.message : 'Could not load your exercises.',
              }));
              return readFailed('exercises')(reason);
            }),
        ),
        // The revision read above already precedes this read, so it is not asked for again.
        when('workouts', () =>
          (revision
            ? api.listWorkouts(windowStart, revision.revision, recentHistoryStart, current)
            : api.listWorkouts(windowStart, undefined, recentHistoryStart, current)
          ).then((nextWorkouts) => {
            if (!current()) return;
            fromServer('workouts', nextWorkouts);
            answeredRef.current.workouts = true;
            loadedWorkouts = nextWorkouts;
            startTransition(() => {
              if (!isSavedCopy(nextWorkouts)) confirmedSaves.serverAnswered('workouts', generation);
              const unlisted = confirmedSaves.unlisted();
              setWorkouts((current) =>
                keepSentCardioMetrics(
                  keepConfirmedSaves(
                    [
                      ...nextWorkouts,
                      ...keepLoadedBefore(current, windowStart, historyStartRef.current),
                    ],
                    unlisted,
                  ),
                  current,
                ),
              );
              markHomeReads('shown', 'workouts');
            });
          }, readFailed('workouts')),
        ),
        when('checkIns', () =>
          api.listBodyMeasurements().then((nextMeasurements) => {
            if (!current()) return;
            fromServer('checkIns', nextMeasurements);
            answeredRef.current.checkIns = true;
            startTransition(() => {
              setMeasurements(nextMeasurements);
              markHomeReads('shown', 'checkIns');
            });
          }, readFailed('checkIns')),
        ),
        when('records', () =>
          takeEarly('records', () => api.listPersonalRecords()).then((nextRecords) => {
            if (!current()) return;
            fromServer('records', nextRecords);
            answeredRef.current.records = true;
            startTransition(() => {
              setPersonalRecords(nextRecords);
              markHomeReads('shown', 'records');
            });
          }, readFailed('records')),
        ),
      ];
      const [dashboardRead, , workoutsRead] = reading;
      void Promise.allSettled([dashboardRead, workoutsRead]).then(() => {
        if (current()) startTransition(() => setPlanRead(true));
      });
      const results = await Promise.allSettled(reading);
      if (!current()) return;
      // Whether a failure leaves anything unknown depends on this device's copies.
      if (results.some((result) => result.status === 'rejected')) await savedCopiesRef.current;
      if (!current()) return;
      // Failed reads, and slow reads answered from this device's saved copy, do not acknowledge
      // the revision, so quiet sync retries them instead of keeping older data until a reload.
      const owed = TRAINING_READS.filter((read) => wanted.has(read) && !answered.has(read));
      if (owed.length)
        unansweredRefreshRef.current = unansweredRefresh(
          unansweredRefreshRef.current,
          target,
          owed,
          Date.now(),
        );
      else {
        unansweredRefreshRef.current = null;
        trainingRevisionRef.current = revision?.revision ?? null;
        setDataRevision(revision?.revision ?? null);
        // Every read was just saved on this device at this revision, so the next opening can
        // start from those copies while it reads again.
        if (revision)
          void api
            .rememberStartupData(revision.revision, dashboardRequestDate)
            .catch(() => undefined);
        window.dispatchEvent(new Event('training-data-refreshed'));
        forgetFinishIfGone(loadedWorkouts, windowStart);
      }
      const firstFailure = results.find(
        (result, index): result is PromiseRejectedResult =>
          result.status === 'rejected' &&
          // Recovery already explains catalogue failures and provides the retry action.
          (index !== 1 || (activeWorkoutStartedAt === null && tab !== 'log')),
      );
      // So does the card of a screen with nothing to show for one of its reads.
      const onCard = readsOnScreen(currentTabRef.current).some(
        (read) => homeReadsRef.current[read] !== 'shown',
      );

      if (manual && owed.length && !firstFailure)
        showToast({ message: 'Showing saved data. Try refreshing again.', variant: 'warning' });
      if (!silent && firstFailure && !onCard)
        showToast({
          message:
            firstFailure.reason instanceof Error
              ? firstFailure.reason.message
              : 'Could not load all of your training data.',
          variant: 'error',
        });
      setLoading(false);
    };

    refreshingDataRef.current += 1;
    try {
      if (activityLabel) await withBackgroundActivity(activityLabel, refresh);
      else await refresh();
    } finally {
      refreshingDataRef.current -= 1;
      // A refresh that was replaced leaves this to the one replacing it.
      if (current()) openingOverRef.current?.();
    }
  }

  /** Try again on a screen that is missing some of its reads. */
  function retryHomeReads() {
    checkConnectionNow();
    if (home.loadError) home.retry();
    markHomeReads('waiting', ...TRAINING_READS);
    setHomeWait('again');
    void refreshData({ manual: true, activityLabel: null });
  }
  const homeReadsView = { reads: homeReads, wait: homeWait, onRetry: retryHomeReads };

  async function refreshScreen() {
    checkConnectionNow();
    void appUpdates.check();
    if (tab === 'dashboard') home.retry();
    await Promise.allSettled([
      // Social shows no training data.
      tab === 'social' ? undefined : refreshData({ manual: true, activityLabel: null }),
      reloadPullRefreshParts(),
    ]);
  }

  useTrainingDataSync(
    async (resumed) => {
      if (
        refreshingDataRef.current ||
        workoutSaving ||
        backgroundActivities.length ||
        loadingOlderHistoryRef.current
      )
        return;
      // After refreshes the server could not fully answer, timed checks pause for longer each
      // time: asking a slow server for everything again every few seconds keeps it slow.
      // Coming back to the app or online still checks at once.
      const owed = unansweredRefreshRef.current;
      if (!resumed && owed && Date.now() < owed.retryAt) return;
      const generation = refreshGenerationRef.current;
      const { revision } = await api.workoutRevision();
      // A local save/refresh may have started while the revision request was in flight.
      if (generation !== refreshGenerationRef.current || refreshingDataRef.current) return;
      // The server's answer replaces whatever was pushed meanwhile, which may be older.
      missedRevisionRef.current = null;
      if (
        !needsTrainingRefresh({
          knownRevision: trainingRevisionRef.current,
          serverRevision: revision,
          cachedDate: dashboardDateRef.current,
          today: localDate(),
        })
      )
        return;
      // The revision just read precedes the reads, so the refresh does not ask for it again.
      await refreshData({ silent: true, activityLabel: null, knownRevision: revision });
    },
    !loading && !workoutSaving && backgroundActivities.length === 0,
    () =>
      unansweredRefreshRef.current !== null ||
      revisionChanged(trainingRevisionRef.current, missedRevisionRef.current),
  );

  // React immediately when another device changes training data over the presence WebSocket.
  const refreshFromPushRef = useRef<(revision: string) => void>(() => undefined);
  refreshFromPushRef.current = (revision: string) => {
    if (!revisionChanged(trainingRevisionRef.current, revision)) return;
    if (
      loading ||
      refreshingDataRef.current ||
      workoutSaving ||
      backgroundActivities.length ||
      loadingOlderHistoryRef.current
    ) {
      // Not pushed again: the quiet check picks it up once the app is free.
      missedRevisionRef.current = revision;
      return;
    }
    void refreshData({ silent: true, activityLabel: null, knownRevision: revision });
  };
  useEffect(() => onTrainingRevision((revision) => refreshFromPushRef.current(revision)), []);

  const historySummary = dashboard?.history ?? null;
  const olderHistoryAvailable = hasOlderHistory(historyStart, historySummary);

  async function loadOlderHistory() {
    if (loadingOlderHistoryRef.current) return;
    if (!hasOlderHistory(historyStartRef.current, historySummary)) return;
    loadingOlderHistoryRef.current = true;
    setOlderHistory({ loading: true, error: null });
    const { start, end } = olderHistoryWindow(historyStartRef.current);
    try {
      const older = await api.listOlderHistory(start, end);
      historyStartRef.current = start;
      setHistoryStart(start);
      setWorkouts((current) => appendOlderWorkouts(current, older.workouts));
      setDashboard((current) =>
        current
          ? { ...current, heatmap: prependOlderDays(current.heatmap, older.heatmap) }
          : current,
      );
      setOlderHistory({ loading: false, error: null });
    } catch (reason) {
      setOlderHistory({
        loading: false,
        error: reason instanceof Error ? reason.message : 'Could not load older workouts.',
      });
    } finally {
      loadingOlderHistoryRef.current = false;
    }
  }

  const loadOlderHistoryRef = useRef(loadOlderHistory);
  loadOlderHistoryRef.current = loadOlderHistory;
  // Stable, so calendar scroll handlers can keep the same callback across renders.
  const onLoadOlderHistory = useCallback(() => void loadOlderHistoryRef.current(), []);
  const olderHistoryProps: OlderHistoryProps = {
    historyStart,
    hasOlder: olderHistoryAvailable,
    loadingOlder: olderHistory.loading,
    olderError: olderHistory.error,
    onLoadOlder: onLoadOlderHistory,
  };

  useEffect(() => {
    const updated = () => {
      void refreshData({ silent: true, activityLabel: null });
    };
    window.addEventListener('training-blocks-updated', updated);
    return () => window.removeEventListener('training-blocks-updated', updated);
    // refreshData reads the current loaded history window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function refreshAfterMutation(): Promise<void> {
    return refreshData({ silent: true, activityLabel: trainingDataActivityLabel('mutation') });
  }

  useEffect(() => {
    if (initialRefreshStartedRef.current) return;
    initialRefreshStartedRef.current = true;
    let cancelled = false;

    // This device's copies as shown, the revision the server is at, and the notice that the
    // copies turned out to be behind it.
    let shown: SavedStartupData | null = null;
    let serverRevision: string | null = null;
    let updated: (() => void) | null = null;
    /**
     * Runs when the copies are on screen and when the server's revision is known. Copies read at
     * that revision are current: nothing has changed since. Otherwise they are behind, so the
     * app says it is updating until the opening reads have replaced them.
     */
    const compare = () => {
      if (cancelled || !shown || !serverRevision || refreshedRef.current) return;
      if (shown.revision === serverRevision) {
        setDataRevision((current) => current ?? serverRevision);
        // The saved dashboard was read for a particular day, so it is only current on that day.
        if (shown.dashboardDate === localDate()) setHomeConfirmed(true);
      } else updated ??= beginBackgroundActivity('Updating your training…');
    };
    const refreshedRef = { current: false };
    const refreshed = () => {
      openingOverRef.current = null;
      refreshedRef.current = true;
      updated?.();
      if (cancelled) return;
      setStartupRefreshed(true);
      // With the answers themselves, so nothing waiting on them runs a moment too early.
      startTransition(() => setHomeConfirmed(true));
    };
    // The app opens with what this device saved the last time it was fully up to date, without
    // waiting for the server, so every screen has its figures at once. Until the server's
    // revision shows the copies are current, nothing is started or recorded from them, and the
    // opening reads replace them with the server's answers either way.
    // The saved dashboard and the other copies are shown together: the dashboard alone would
    // open Home with counts worked out from lists that have not been read yet.
    openingOverRef.current = refreshed;
    savedCopiesRef.current = Promise.all([
      readDashboardCache().catch(() => null),
      // Unreadable copies only mean waiting for the server, as before.
      api.savedStartupData(historyStartRef.current).catch(() => null),
      // Saves confirmed after those copies were made.
      confirmedSaves.restore().catch(() => undefined),
      primeBodyGoalsFromDevice(),
    ]).then(([cachedDashboard, saved]) => {
      if (cancelled) return;
      // The server's dashboard can arrive first; this device's older copy never replaces it.
      if (cachedDashboard) {
        setDashboard((current) => current ?? cachedDashboard);
        markHomeReads('shown', 'dashboard');
      }
      const answered = answeredRef.current;
      const unlisted = confirmedSaves.unlisted();
      if (answered.workouts) setWorkouts((current) => keepConfirmedSaves(current, unlisted));
      if (!saved) return;
      // Read by read, so a copy that comes after the server's answers still fills in for one
      // that failed.
      if (!answered.exercises)
        setExerciseCatalogue({ exercises: saved.exercises, loaded: true, error: null });
      if (!answered.workouts) setWorkouts(keepConfirmedSaves(saved.workouts, unlisted));
      if (!answered.records) setPersonalRecords(saved.personalRecords);
      if (!answered.checkIns) setMeasurements(saved.measurements);
      markHomeReads('shown', 'exercises', 'workouts', 'records', 'checkIns');
      setLoading(false);
      shown = saved;
      compare();
    });
    const opening = (revision: string) => {
      if (cancelled) return;
      setOpeningRevision(revision);
      serverRevision = revision;
      compare();
    };
    // The reads do not wait for the saved dashboard. With the revision from the session check
    // they start at once; otherwise they ask for it first.
    void Promise.resolve().then(() => {
      if (!cancelled)
        void refreshData({ knownRevision: startRevision, onRevision: opening, opening: true });
    });

    return () => {
      cancelled = true;
      updated?.();
      initialRefreshStartedRef.current = false;
      // This ref is a request generation counter, not a DOM ref.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++refreshGenerationRef.current;
    };
    // Later reads follow mutations and quiet cross-device revision checks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // The CSV guide belongs to Settings; going back or switching screens closes it.
    if (csvGuideOpen && tab !== 'settings') setCsvGuideOpen(false);
  }, [csvGuideOpen, tab]);

  // Before the effects below, which may step back at once when the app starts.
  useLayoutEffect(() => {
    // The app restores each screen's scroll itself; the browser's restore would fight it.
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    const restoreNavigation = (event: PopStateEvent) => {
      const { entry } = appHistory;
      const arrival = appHistory.arrived(event.state);
      if (arrival === 'settled') return;
      // A Train together link opened over a saved workout's editor joins without leaving it: more
      // may be typed there before the answer comes.
      // Taken here: a popup that closes at once puts its own address over the link's.
      const invited = captureTrainInvite() !== null;
      if (invited) setTrainInviteTick((tick) => tick + 1);
      const friend = captureFriendInvite();
      if (friend) setFriendInvite(friend);
      if (invited && currentTabRef.current === 'log' && workoutEditGuardRef.current !== null) {
        appHistory.dropLink();
        return;
      }
      const next = isAppHistoryState(event.state) ? event.state : null;
      const steps = next ? next.index - entry.index : 0;
      // The browser's Back closes an open sheet, dialog or menu first and keeps the screen behind.
      // The app's own arrow leaves one that opened just now.
      const stay = () => appHistory.stay(event.state);
      if (arrival === 'moved' && steps <= 0 && closeTopOverlay(stay)) return;
      const nextTab = next?.tab ?? appTabFromHash(window.location.hash);
      const shown = currentTabRef.current;
      const editingHome = shown === 'dashboard' && entry.view === 'edit';
      if (editingHome && (homeRef.current.saving || homeRef.current.dragging)) {
        stay();
        return;
      }
      // The browser's Back and Forward ask too, and stay on the editor until its changes are
      // discarded.
      const editorGuard = editingHome
        ? homeEditGuardRef
        : shown === 'log'
          ? workoutEditGuardRef
          : splitEditGuardRef;
      // The split editor closes with its page, so Discard goes on; the others are closed first.
      const goOn = steps > 0 && shown === 'split' ? () => window.history.go(steps) : undefined;
      if ((nextTab !== shown || editingHome) && editorGuard.current?.(goOn)) {
        stay();
        return;
      }
      scrollPositionsRef.current.set(entry.index, window.scrollY);
      appHistory.follow(event.state, nextTab);
      const view = next?.view;
      if (editingHome) homeRef.current.cancel();
      if (nextTab === 'settings') selectSettingsGroup(isSettingsGroupId(view) ? view : null);
      if (nextTab === 'progress') {
        setExerciseOpener(next?.from);
        showExercise(view ?? null, shown === 'progress');
      } else if (shown === 'progress' && steps < 0) {
        // Back closes the exercise it leaves; the tab bar would keep it open.
        showExercise(null, false);
      }
      if (nextTab === shown) {
        if (view === 'edit' && homeRef.current.loaded) homeRef.current.edit();
        else if (view === 'edit') appHistory.show({ tab: nextTab }, 'replace');
        // The list of exercises keeps its own place.
        const scroll = scrollPositionsRef.current.get(appHistory.entry.index) ?? 0;
        if (nextTab === 'settings') requestAnimationFrame(() => window.scrollTo(0, scroll));
        return;
      }
      navigationActionRef.current = 'pop';
      setNavDirection('back');
      setTabState(nextTab);
    };

    window.addEventListener('popstate', restoreNavigation);
    return () => window.removeEventListener('popstate', restoreNavigation);
  }, [appHistory, selectSettingsGroup, showExercise]);

  useLayoutEffect(() => {
    // Only the committed tab owns the scroll position, even if a later tap interrupts a render.
    currentTabRef.current = tab;
    const action = navigationActionRef.current;
    // Screens share the page scroll: new screens open at the top, and going back returns to
    // where that screen was left.
    // Runs before any screen's own animation-frame scroll (e.g. revealing an opened workout).
    window.scrollTo(
      0,
      action === 'pop'
        ? (scrollPositionsRef.current.get(appHistory.entry.index) ?? 0)
        : (restoreScrollRef.current ?? 0),
    );
    restoreScrollRef.current = null;
    navigationActionRef.current = 'replace';
    // The guide, say, stays open while the screen behind it changes.
    overlaysChanged();
    if (action === 'pop') return;
    const view =
      tab === 'dashboard' || tab === 'settings' || tab === 'progress'
        ? viewsRef.current[tab]
        : undefined;
    appHistory.show({ tab, view }, action);
  }, [appHistory, tab]);

  useLayoutEffect(() => {
    // Editing Home is a page of its own too: Back ends it, and Save and Cancel step back over it.
    viewsRef.current.dashboard = home.editing ? 'edit' : undefined;
    if (currentTabRef.current !== 'dashboard') return;
    if ((appHistory.entry.view === 'edit') === home.editing) return;
    appHistory.show(
      { tab: 'dashboard', view: viewsRef.current.dashboard },
      home.editing ? 'open' : 'replace',
    );
  }, [appHistory, home.editing]);

  useEffect(
    () =>
      watchOverlays(() => {
        const { entry, place } = appHistory;
        if (place.tab !== 'dashboard') return;
        const open = overlayOpen();
        if (open && isHomePlace(place)) {
          scrollPositionsRef.current.set(entry.home ?? entry.index, window.scrollY);
          appHistory.show({ tab: 'dashboard', view: POPUP_VIEW }, 'open');
        } else if (!open && place.view === POPUP_VIEW) {
          appHistory.show({ tab: 'dashboard' }, 'replace');
        }
      }),
    [appHistory],
  );

  /** The finished pop-up's lines. They are extra: a workout is never held up by them. */
  function finishNews(
    summary: FinishSummary,
    borders: ProfileBorder[] | null,
    describe?: DescribeFinish,
  ) {
    try {
      return describe?.({
        summary,
        workouts: shownWorkouts,
        history: historySummary,
        olderBefore: historySummary && !olderHistoryAvailable ? null : historyStart,
        borders,
        today: localDate(),
      });
    } catch {
      return null;
    }
  }

  async function saveWorkout(payload: WorkoutInput, describe?: DescribeFinish) {
    const wasEditing = editingWorkout !== null;
    const resumedId = resumingWorkoutId;
    if (!wasEditing) {
      // The kept Collection does not know of workouts still waiting to send, so it says nothing then.
      const borders = finishedQueue.items.length ? null : cachedCollection()?.borders.borders;
      const pendingSave = finishedQueue.queue(payload);
      const built = buildFinishSummary(payload, exercises, shownWorkouts, Date.now(), resumedId);
      const summary = { ...built, news: finishNews(built, borders ?? null, describe) };
      // A resumed workout's earlier records were told after its first finish.
      const told = resumedId ? personalRecords.filter((r) => r.workout_id === resumedId) : [];
      noteNamedRecords(finishedWorkoutKey({ pendingSave }), [
        ...new Set([...namedRecords(summary), ...told.map((record) => record.exercise_id)]),
      ]);
      rememberFinish(summary);
      setActiveWorkoutStartedAt(null);
      setActivePartnerId(null);
      setResumingWorkoutId(null);
      setTab('dashboard');
      void trainTogether.refresh({ silent: true });
      return;
    }
    setWorkoutSaving(true);
    ++refreshGenerationRef.current;
    // An edit stays open, showing Saving…, until the save is confirmed; then it returns to the
    // screen it was opened from. A failed save leaves the changes and the error in front of you.
    let saved: TrackedWorkout;
    try {
      saved = await withBackgroundActivity(
        wasEditing || resumedId ? 'Saving workout changes…' : 'Saving workout…',
        () =>
          editingWorkout
            ? conflictPrompt.saveEdit(editingWorkout, payload, {
                workouts,
                since: historyStartRef.current,
              })
            : resumedId
              ? api.updateWorkout(resumedId, payload)
              : api.createWorkout(payload),
      );
    } catch (error) {
      if (error instanceof WorkoutEditDiscarded) {
        // The other device's version was chosen: close the editor and show what is saved.
        setEditingWorkout(null);
        leaveWorkoutEditor();
        void refreshData({ silent: true });
        return;
      }
      if (error instanceof WorkoutEditKeptOpen || trainJoinWaitingRef.current) {
        // They may have left while the server was looking. Shown before the editor takes focus.
        // A session that waits for this edit needs it finished, so its editor comes back too.
        flushSync(() => setTab('log'));
        if (trainJoinWaitingRef.current) showTrainJoinWaits(trainSessionRef.current, false);
        throw error;
      }
      if (currentTabRef.current !== 'log')
        showToast({
          message:
            'Your workout could not be saved. Return to the workout to retry; your entries are still here.',
          variant: 'error',
        });
      throw error;
    } finally {
      setWorkoutSaving(false);
    }

    completeWorkoutSave(saved, wasEditing, resumedId);
  }

  function completeWorkoutSave(
    answer: TrackedWorkout,
    wasEditing: boolean,
    resumedId: string | null,
    queued?: SavedFromQueue,
  ) {
    const saved = queued
      ? withSentCardioMetrics(answer, queued.finished.pendingSave.payload)
      : answer;
    const counts = !wasEditing && queued !== undefined;
    confirmedSaves.add({
      workout: saved,
      finished: counts ? queued.finished : null,
      isNew: counts && resumedId === null,
      unlisted: true,
      uncounted: true,
      refresh: refreshGenerationRef.current,
    });
    setWorkouts((current) => upsertWorkoutByRecency(current, saved));
    // A queued save may finish after the user has opened another workout for editing.
    if (wasEditing) {
      // A start that waited for this save opens in the editor's place.
      if (!heldStartRef.current) leaveWorkoutEditor();
      setEditingWorkout(null);
      // A deletion still waiting for its Undo goes through, so the two toasts never overlap.
      workoutDeletion.flush();
      showToast({ message: 'Workout saved', dismissLabel: 'Dismiss workout saved notification' });
    }

    if (!wasEditing) {
      const signature = (record: PersonalRecord) =>
        `${record.scope ?? 'all_time'}:${record.block_id ?? ''}:${record.exercise_id}:${record.record_type}:${record.weight_kg ?? record.normalized_weight}:${record.record_type === 'weight' ? (record.weight_kg ?? record.value) : record.value}`;
      const existing = new Set(
        personalRecords.filter((record) => record.workout_id === resumedId).map(signature),
      );
      void api
        .listPersonalRecords({ workoutId: saved.id })
        .then((records) => {
          const fresh = records.filter((record) => !existing.has(signature(record)));
          const isTold = (summary: FinishSummary | null) =>
            summary?.news && finishSummaryIsFor(summary, saved);
          // Every pop-up of this workout: closed ones, the open one, and one of an earlier visit.
          const named = new Set([
            ...(queued?.finished.pendingSave.namedRecords ?? []),
            ...closedFinishes.current.filter(isTold).flatMap(namedRecords),
          ]);
          const open = finishSummaryRef.current;
          // The open pop-up names its records itself and corrects them in place. One on a lift
          // it has no line for is celebrated here, so its height never changes.
          if (open && isTold(open)) {
            const checked = {
              ...open,
              records: fresh.map(({ id, exercise_id, scope }) => ({ id, exercise_id, scope })),
            };
            for (const id of namedRecords(checked)) named.add(id);
            setFinishSummary(checked);
            writeFinishSummary(finishSummaryOwner, checked);
          }
          const untold = fresh.filter((record) => !named.has(record.exercise_id));
          if (!untold.length) return;
          // Several workouts can sync together after a reconnection; celebrate all their records.
          setCompletionRecords((current) => [
            ...current,
            ...untold.filter((record) => !current.some((item) => item.id === record.id)),
          ]);
        })
        .catch(() => undefined);
    }
    // Refresh once the last waiting workout lands rather than after each one.
    if (!queued || queued.remaining === 0)
      void refreshData({
        silent: true,
        activityLabel: queued ? undefined : 'Updating workout data…',
        knownRevision: revisionAfterSave(saved),
      });
  }

  /** Returns from a saved workout's editor to the screen it was opened from, at its place. */
  function leaveWorkoutEditor() {
    // A session joined meanwhile opens in the editor's place.
    if (currentTabRef.current !== 'log' || trainJoinWaitingRef.current) return;
    if (!appHistory.back()) setTab('history', 'replace');
  }

  // Noted on this device while its Undo shows: closing the app sends it, too late to note it.
  useEffect(
    () => confirmedSaves.awaitDeletion(workoutDeletion.pending),
    // The actions stay the same for the signed-in account.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [workoutDeletion.pending],
  );
  function deleteWorkout(workout: TrackedWorkout) {
    if (workoutSaveBlocked || blockedWhileSyncing(workout.id)) return;
    workoutDeletion.request(workout);
  }

  async function commitWorkoutDelete(workout: TrackedWorkout) {
    confirmedSaves.deleting(workout);
    try {
      await withBackgroundActivity('Deleting workout…', async () => {
        await api.deleteWorkout(workout.id);
        confirmedSaves.confirmDeletion(workout, refreshGenerationRef.current);
        if (workout.id === resumingWorkoutId) {
          clearActiveWorkoutDraft();
          setActiveWorkoutStartedAt(null);
          setResumingWorkoutId(null);
        }
        if (finishSummaryRef.current && finishSummaryIsFor(finishSummaryRef.current, workout))
          rememberFinish(null);
        await refreshData({ activityLabel: null });
      });
    } catch (error) {
      // Refused, or its answer was lost: it shows again, until the server says otherwise.
      if (confirmedSaves.cancelDeletion(workout.id))
        void refreshData({ silent: true, activityLabel: null });
      showToast({
        message: error instanceof Error ? error.message : 'Could not delete that workout.',
        variant: 'error',
      });
    }
  }

  async function undoWorkoutImport(id: string) {
    const result = await withBackgroundActivity('Undoing import…', async () => {
      const undone = await api.undoImportBatch(id);
      await api.refreshBodyMeasurements().catch(() => undefined);
      await refreshData({ activityLabel: null });
      return undone;
    });
    showToast(importUndoneMessage(result));
  }

  async function importWorkoutCsv(file: File, options?: WorkoutImportOptions) {
    const result = await withBackgroundActivity('Importing workouts…', async () => {
      const imported = await api.importWorkouts(file, options);
      await api.refreshBodyMeasurements().catch(() => undefined);
      await workoutTypes.reload();
      await refreshData({ activityLabel: null });
      return imported;
    });
    showToast(importSavedMessage(result));
  }

  async function restoreAccountArchive(file: File) {
    await api.restoreAccountArchive(file);
    // A restore replaces splits, blocks, layout and preferences as well as training, so the
    // app reloads once to read them all again, then confirms.
    try {
      window.sessionStorage.setItem(BACKUP_RESTORED_KEY, '1');
    } catch {
      // The restore succeeded either way; only the confirmation is lost.
    }
    window.location.reload();
  }

  async function deleteSampleData() {
    try {
      await withBackgroundActivity('Removing sample workouts…', async () => {
        await api.deleteSampleData();
        await api.refreshBodyMeasurements().catch(() => undefined);
        await refreshData({ activityLabel: null });
      });
      showToast('Sample workouts removed. They will not be seeded again.');
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : 'Could not remove sample data.',
        variant: 'error',
      });
    }
  }

  function startWorkout(
    workoutDate = localDate(),
    replaceActiveWorkout = false,
    template: SessionTemplate | null = null,
    category: WorkoutCategory | null = null,
    startType: WorkoutType | null = null,
  ) {
    // It takes the place of a saved workout being edited, perhaps behind another screen.
    const again = () =>
      startWorkoutRef.current(workoutDate, replaceActiveWorkout, template, category, startType);
    if (workoutSaveBlocked || popupOverEdit()) {
      setHeldStart({ run: again });
      return;
    }
    if (editingWorkout && workoutEditGuardRef.current?.(again)) return;
    if (replaceActiveWorkout) clearActiveWorkoutDraft();
    const storedDraft = replaceActiveWorkout ? null : readActiveWorkoutDraft();
    const freshStart = !storedDraft && activeWorkoutStartedAt === null;
    const usesStart = freshStart || replaceActiveWorkout;
    setWorkoutTemplate(usesStart ? template : null);
    setWorkoutStartCategory(usesStart ? category : null);
    setWorkoutStartType(usesStart ? startType : null);
    const startedAt = storedDraft?.startedAt ?? Date.now();
    if (freshStart) rememberFinish(null);
    setEditingWorkout(null);
    setResumingWorkoutId(storedDraft?.resumingWorkoutId ?? null);
    setActiveWorkoutStartedAt(startedAt);
    setWorkoutStartDate(storedDraft?.workoutDate ?? workoutDate);
    setTab('log');
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => false);
    if (freshStart) remindAboutRestAlerts();
  }

  const startWorkoutRef = useRef(startWorkout);
  startWorkoutRef.current = startWorkout;
  useEffect(() => {
    if (!heldStart || workoutSaveBlocked) return;
    const start = () => {
      setHeldStart(null);
      openUninvited(heldStart.run);
    };
    if (popupOverEdit()) return onPopupsClosed(start);
    start();
  }, [heldStart, workoutSaveBlocked]);
  useLayoutEffect(
    () => () => {
      // Someone who goes elsewhere while an editor is being saved stays there: a start chosen
      // before that no longer opens. Checked before the editor's page is taken down.
      const saving = editingWorkoutSavingRef.current || splitSaveHoldRef.current;
      if (!saving && !heldStartRef.current) return;
      waitingStartRef.current?.finish();
      waitingStartRef.current = null;
      setHeldStart(null);
    },
    [tab],
  );
  /** Starts cardio from the saved cardio exercises, or else from the most recent cardio workout. */
  const startCardioRef = useRef(() => {});
  startCardioRef.current = () => {
    const cardio = workoutTypes.types.find((type) => type.id === 'cardio');
    const saved = workoutTypes.savedExercises.cardio;
    startWorkout(
      localDate(),
      false,
      cardio && saved?.length
        ? typeSessionTemplate(cardio, saved, 'Cardio workout', localDate(), weightUnit)
        : sessionTemplateFor(workouts, 'cardio', localDate(), weightUnit),
      'cardio',
    );
  };
  const upNextRef = useRef(upNext);
  upNextRef.current = upNext;
  const startMenuUpNextRef = useRef(startMenuUpNext);
  startMenuUpNextRef.current = startMenuUpNext;

  /** Puts a start on hold, in place of an earlier one, and shows that it waits. */
  function holdStart(run: () => void): WaitingStart {
    waitingStartRef.current?.finish();
    const endActivity = beginBackgroundActivity('Getting your latest training…');
    const finish = () => {
      endActivity();
      setStartingWorkoutId(null);
    };
    return (waitingStartRef.current = { run, finish });
  }

  /** Shows the hold on the Repeat button of the saved workout too. */
  function showStarting(waiting: WaitingStart, workoutId: string) {
    waiting.workoutId = workoutId;
    setStartingWorkoutId(workoutId);
  }

  /**
   * Runs a start that follows Home's figures (the recommended day, a split day, recent cardio).
   * Before those are confirmed current, Home may show an older copy, so the start waits and
   * then uses the confirmed figures rather than what was on screen when it was chosen.
   */
  function startWhenHomeConfirmed(run: () => void) {
    if (startsReadyRef.current) {
      run();
      return;
    }
    holdStart(run);
  }
  useEffect(() => {
    if (!startsReady) return;
    const waiting = waitingStartRef.current;
    waitingStartRef.current = null;
    // It was chosen a while ago, so by now a split may be being saved.
    if (waiting) waiting.run = openUninvited.bind(null, waiting.run);
    waiting?.finish();
    waiting?.run();
  }, [startsReady]);

  /** Discards the live workout for one on a calendar day, once the person has confirmed it. */
  function replaceOnDay(workoutDate: string, start?: PlannedStart) {
    startWorkout(workoutDate, true, start?.template, start?.category, start?.type);
  }

  /**
   * Starts a workout on a calendar day. Today started with the split's plan follows Home; a
   * missed day's plan is already settled.
   */
  function startOnDay(workoutDate = localDate(), start?: PlannedStart) {
    const run = () =>
      startWorkoutRef.current(
        workoutDate,
        false,
        start?.template ?? null,
        start?.category ?? null,
        start?.type ?? null,
      );
    if (start && workoutDate >= localDate()) startWhenHomeConfirmed(run);
    else run();
  }

  /**
   * Runs a start that repeats a workout from before the loaded months. A newer session of its
   * exercises can be in the older history alone, so a missing summary is waited for, and asked for
   * again when it failed. Without it the workout starts with its own sets, and says so.
   */
  async function startWithOlderHistory(run: () => void, workoutId: string) {
    const waiting = holdStart(run);
    showStarting(waiting, workoutId);
    const read = async () =>
      (await baselinesReadRef.current) ||
      (baselinesReadRef.current ?? loadHistoryBaselines(historyStartRef.current));
    const loaded = await Promise.race([
      read(),
      // A little longer than a slow answer takes to be replaced by the copy saved here.
      new Promise<false>((resolve) =>
        window.setTimeout(() => resolve(false), SAVED_COPY_AFTER_MS + 1000),
      ),
    ]);
    // Another start took its place, or the account's screens have gone.
    if (waitingStartRef.current !== waiting) return;
    waitingStartRef.current = null;
    waiting.finish();
    const starts = !readActiveWorkoutDraft();
    run();
    if (starts && !loaded)
      showToast({
        message: 'Started with the sets of that session. Newer ones could not be checked.',
        variant: 'warning',
      });
  }
  useEffect(
    () => () => {
      waitingStartRef.current = null;
    },
    [],
  );

  const workoutTypesRef = useRef(workoutTypes);
  workoutTypesRef.current = workoutTypes;
  /** Starts a workout today with these exercises, their type and each one's latest sets. */
  function startTemplate(saved: SessionTemplate) {
    const { id, workout_date: savedOn } = saved.sourceWorkout;
    // A second tap while it waits.
    if (waitingStartRef.current?.workoutId === id) return;
    const begin = () => {
      const start = () => {
        const { types, loading, error } = workoutTypesRef.current;
        const { template, category } = startUnderSavedType(saved, types, !loading && !error);
        startWorkoutRef.current(localDate(), false, template, category);
      };
      const older = savedOn < historyStartRef.current;
      if (older && !historyBaselinesRef.current) void startWithOlderHistory(start, id);
      else start();
    };
    startWhenHomeConfirmed(begin);
    const waiting = waitingStartRef.current;
    if (waiting?.run === begin) showStarting(waiting, id);
  }

  /** Starts the recommended day as it stands once Home's figures are confirmed. */
  function startUpNext(source: 'home' | 'menu') {
    startWhenHomeConfirmed(() => {
      const next = source === 'home' ? upNextRef.current : startMenuUpNextRef.current;
      startWorkoutRef.current(
        localDate(),
        false,
        next.template,
        next.recommendation?.category ?? null,
        next.type ?? null,
      );
    });
  }

  function remindAboutRestAlerts() {
    const startedAt = Date.now();
    setRestAlertsAskedAt(null);
    void shouldShowRestAlertReminder().then((show) => {
      if (show) setRestAlertsAskedAt(startedAt);
    });
  }

  function editWorkout(workout: TrackedWorkout) {
    if (workoutSaveBlocked || blockedWhileSyncing(workout.id)) return;
    setEditingWorkout(workout);
    setWorkoutStartDate(workout.workout_date);
    setTab('log');
  }

  function resumeWorkout(workout: TrackedWorkout) {
    if (workoutSaveBlocked || blockedWhileSyncing(workout.id) || activeWorkoutStartedAt !== null)
      return;
    clearActiveWorkoutDraft();
    rememberFinish(null);
    setEditingWorkout(null);
    setResumingWorkoutId(workout.id);
    setActiveWorkoutStartedAt(Date.now());
    setWorkoutStartDate(workout.workout_date);
    setTab('log');
    if (navigator.storage?.persist) void navigator.storage.persist().catch(() => false);
    remindAboutRestAlerts();
  }

  async function saveMeasurement(payload: {
    measurement_date: string;
    weight_kg: number;
    body_fat_pct: number | null;
    notes: string | null;
  }) {
    await api.saveBodyMeasurement(payload);
    setMeasurements(await api.localBodyMeasurements());
  }

  async function deleteMeasurement(id: string) {
    try {
      await api.deleteBodyMeasurement(id);
      setMeasurements(await api.localBodyMeasurements());
      showToast('Body measurement deleted.');
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : 'Could not delete that measurement.',
        variant: 'error',
      });
    }
  }

  async function updateExerciseFavorite(exerciseId: string, isFavorite: boolean) {
    const updated = await withBackgroundActivity('Updating exercise…', () =>
      api.updateExerciseFavorite(exerciseId, isFavorite),
    );
    setExercises((current) =>
      current.map((exercise) => (exercise.id === updated.id ? updated : exercise)),
    );
  }

  async function updateExercisePartialSets(
    exerciseId: string,
    enabled: boolean,
    weekStart: string,
  ) {
    const updated = await api.updateExercisePartialSets(exerciseId, enabled, weekStart);
    setExercises((current) =>
      current.map((exercise) => (exercise.id === updated.id ? updated : exercise)),
    );
    await refreshData({ silent: true, activityLabel: null });
    return updated;
  }

  async function createExercise(input: ExerciseCreateInput): Promise<Exercise> {
    const exercise = await withBackgroundActivity('Creating exercise…', () =>
      api.createExercise(input),
    );
    setExercises((current) => mergeUniqueById(current, [exercise]));
    return exercise;
  }

  function discardActiveWorkout() {
    clearActiveWorkoutDraft();
    setActiveWorkoutStartedAt(null);
    setActivePartnerId(null);
    setResumingWorkoutId(null);
    setTab('dashboard');
    void trainTogether.refresh({ silent: true });
  }

  function updateRestTimerPreference(enabled: boolean) {
    saveRestTimerPreference(enabled);
    setRestTimerEnabled(enabled);
  }

  function updateRestTimesPreference(enabled: boolean) {
    saveRestTimesPreference(enabled);
    setShowRestTimes(enabled);
  }

  function openSetting(destination: SettingsDestination) {
    setSettingsJump({ destination, serial: ++settingsJumpSerial.current });
    // Heart-rate zones are edited on the cardio trend page, opened from Sessions.
    if (destination.page === 'cardio') setCardioTrendRequest((request) => request + 1);
    if (destination.page === 'settings' && destination.group)
      openPage('settings', destination.group);
    else setTab(destination.page);
  }

  function openSplits(routineId?: string) {
    setSplitDestination({ routineId });
    setTab('split');
  }

  /** A split's save failed after they had left its editor, which opens again as it was typed. */
  function offerSplitDraft(draft: SplitDraft, reason: unknown) {
    // Someone else may have signed in since.
    if (!trainMountedRef.current || trainUserIdRef.current !== user?.id) return;
    const { edit } = splitDestination;
    const open = () => {
      setSplitDestination(({ opened = 0 }) => ({ edit, draft, opened: opened + 1 }));
      setTab('split');
    };
    setLostSplit({
      account: user?.id,
      splitId: draft.value.id,
      // Without an answer, the change may have been stored all the same.
      message: isConnectionFailure(reason)
        ? 'Your split may not have been saved.'
        : "Your split wasn't saved.",
      edit: () => {
        setLostSplit(null);
        // Another split may be open there by now, with changes of its own.
        if (!splitEditGuardRef.current?.(open)) open();
      },
      shown: true,
    });
  }

  useEffect(() => {
    // Another message took its place. It comes back after that, since only it leads to the draft.
    if (lostSplit && !lostSplit.shown && !toastActive) setLostSplit({ ...lostSplit, shown: true });
  }, [lostSplit, toastActive]);

  useEffect(() => {
    // Back and Forward then open the split as it is stored.
    if (tab !== 'split')
      setSplitDestination((current) =>
        current.draft ? { ...current, draft: undefined } : current,
      );
  }, [tab]);

  function openSplitSchedule() {
    setSplitDestination({});
    setTab('split');
  }

  /** Edit split buttons go straight to the active split's editor, or to the library without one. */
  function editActiveSplit() {
    setSplitDestination({ edit: true });
    setTab('split');
  }

  /** Saves the split's new day and reloads Home; a refused move throws. */
  async function moveSplit(
    step: number,
    label: string,
    options?: Parameters<typeof api.moveTrainingSplit>[1],
  ) {
    setSplitMoving(true);
    try {
      await withBackgroundActivity(label, async () => {
        await api.moveTrainingSplit(step, options);
        await refreshData({ silent: true, activityLabel: null });
      });
    } finally {
      setSplitMoving(false);
    }
  }

  async function undoSplitMove(step: number, restSaved: boolean) {
    try {
      await moveSplit(step, 'Undoing…', { rest_saved: restSaved });
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : 'Could not undo that change.',
        variant: 'error',
      });
    }
  }

  async function skipSplitDay() {
    if (!splitSkip || splitMoving) return;
    const { split, from, to } = splitSkip;
    const restSaved = split.rest_saved === true;
    try {
      await moveSplit(to, 'Skipping…', { rest_saved: restSaved });
    } catch (error) {
      showToast({
        message: error instanceof Error ? error.message : 'Could not skip this day.',
        variant: 'error',
      });
      return;
    }
    showToast({
      message: splitSkipMessage(splitSkip, workoutTypes.types),
      action: { label: 'Undo', run: () => undoSplitMove(from, restSaved) },
    });
  }

  function openAllSettings() {
    setSettingsJump(null);
    selectSettingsGroup(null);
    setTab('settings');
  }

  /** Opens the place a tip's button names. */
  const openTipTargetRef = useRef<(action: TipAction) => void>(() => undefined);
  openTipTargetRef.current = (action) => {
    switch (action.target) {
      case 'machine-weights': {
        const exerciseId = action.exerciseId ?? multiMachineExerciseId(workouts);
        if (exerciseId) setMachineWeightsFor(exerciseId);
        openHistorySection('progress', exerciseId);
        break;
      }
      case 'weight-goal':
        setBodyGoalRequest((count) => count + 1);
        setTab('body');
        break;
      case 'training-blocks':
        setTipBlocksOpen(true);
        break;
      case 'home-edit':
        setTab('dashboard');
        home.edit();
        break;
      case 'profile':
        setTab('profile');
        break;
      case 'split':
        openSplitSchedule();
        break;
      case 'appearance':
        setSettingsJump(null);
        openPage('settings', 'appearance');
        break;
    }
  };
  useEffect(() => onTipTarget((action) => openTipTargetRef.current(action)), []);

  function updateBodyTrendPreference(preference: BodyTrendPreference) {
    saveBodyTrendPreference(preference);
    setBodyTrendPreference(preference);
  }

  const nestedHeader =
    tab === 'split'
      ? { title: 'Your splits', subtitle: null }
      : tab === 'settings'
        ? {
            title: settingsGroup ? SETTINGS_GROUP_LABELS[settingsGroup] : 'Settings',
            subtitle: null,
          }
        : tab === 'videos' && videosAllowed
          ? { title: 'Videos', subtitle: 'Workout clips • uploads' }
          : tab === 'profile'
            ? { title: 'Profile', subtitle: user ? user.display_name : 'Account • security' }
            : tab === 'shared-profile' && sharedProfile
              ? { title: sharedProfile.name, subtitle: 'Shared profile' }
              : tab === 'admin' && isAdmin
                ? { title: 'Admin console', subtitle: 'Accounts • switches • server' }
                : null;
  useEffect(() => {
    // After the first load, so a load error shown when it finishes cannot replace it.
    if (loading || !backupRestoredNotice) return;
    backupRestoredNotice = false;
    showToast(BACKUP_RESTORED_MESSAGE);
  }, [loading, showToast]);

  const activeMainTab = mainTabFor(tab);
  const liveSheetOpen = tab === 'log' && !editingWorkout && activeWorkoutStartedAt !== null;
  const showTabBar = (tab !== 'log' && tab !== 'split') || liveSheetOpen;
  // A finished workout the server refused shows its review card on Home instead.
  const finishPopupOpen =
    finishSummary !== null &&
    tab === 'dashboard' &&
    !homeUnknown &&
    !signingIn &&
    !guideRequested &&
    !(
      finishedWaiting &&
      (finishedQueue.outdated ||
        finishedQueue.refusals[finishedWorkoutKey(finishedWaiting)] !== undefined)
    ) &&
    !(workoutDeletion.pending && finishSummaryIsFor(finishSummary, workoutDeletion.pending));
  // Everything that opens by itself waits for its turn; what was asked for opens at once.
  const turn = useLaunchPrompt({
    userId: user?.id ?? null,
    waiting: {
      onboarding: guideWaiting || importStepPending,
      release: announcement.open && !announcement.requested,
      'home-guide': homeScreenGuide.open && !homeScreenGuide.requested,
      // Drawn from Home's figures, and records that it was shown.
      'weekly-review': weeklyReviewWaiting && homeKnown,
      'rest-alerts': restAlertsAskedAt !== null,
      ...(rewardsWaiting && { [rewardsWaiting]: true }),
    },
    place:
      tab === 'dashboard' &&
      !home.editing &&
      !loading &&
      !signingIn &&
      sessionConfirmed &&
      homeConfirmed
        ? 'home'
        : tab === 'log' && !editingWorkout
          ? 'workout'
          : null,
    covered:
      toastActive ||
      guideRequested ||
      homeScreenGuide.requested ||
      moreRewards !== null ||
      finishPopupOpen ||
      completionRecords.length > 0 ||
      workoutDeletion.pending !== null,
    workoutRunning: activeWorkoutStartedAt !== null,
    workoutStartedAt: restAlertsAskedAt,
    notices: appNotices,
  });
  const prompt = nextOnboardingPrompt({
    tour: guideRequested || (turn === 'onboarding' && guideWaiting),
    importStep: turn === 'onboarding' && importStepPending,
    release: announcement.requested || (turn === 'release' && announcement.open),
    releaseHeld: false,
  });
  const restAlertReminderOpen = turn === 'rest-alerts';
  const homeGuideShown =
    prompt === null &&
    (homeScreenGuide.requested || (turn === 'home-guide' && homeScreenGuide.open));
  // New borders and badges are asked for behind the finish pop-up, and shown once it has closed.
  const rewardsMayAsk =
    !loading &&
    !signingIn &&
    sessionConfirmed &&
    homeConfirmed &&
    tab !== 'log' &&
    !prompt &&
    !homeGuideShown &&
    !weeklyReviewOpen;
  useEffect(() => {
    // After the finish pop-up, new records or an error on screen, so it covers none of them.
    if (
      !moreRewards ||
      unlockSpotlightOpen ||
      finishPopupOpen ||
      toastActive ||
      completionRecords.length > 0
    )
      return;
    setMoreRewards(null);
    showToast({
      message: moreRewardsLabel(moreRewards.count),
      duration: 'important',
      action: {
        label: 'Open',
        run: () => {
          dismissToast();
          setCollectionToOpen(moreRewards);
          setTab('profile');
        },
      },
    });
  }, [
    moreRewards,
    unlockSpotlightOpen,
    finishPopupOpen,
    toastActive,
    completionRecords.length,
    showToast,
    dismissToast,
    setTab,
  ]);
  useEffect(() => {
    configureTips({
      page: tab,
      ready:
        !loading &&
        homeConfirmed &&
        homeKnown &&
        !signingIn &&
        announcement.checked &&
        !prompt &&
        !turn &&
        !guideWaiting &&
        !importStepPending &&
        !csvGuideOpen &&
        !homeGuideShown &&
        !home.editing &&
        !toastActive &&
        !unlockSpotlightOpen &&
        moreRewards === null &&
        !finishPopupOpen &&
        completionRecords.length === 0 &&
        !workoutSaveBlocked &&
        finishedQueue.items.length === 0,
      resting: restEndsAt !== null && restEndsAt > Date.now(),
      workoutCount: tipWorkoutCount(workouts, dashboard?.history?.total_workouts),
    });
  }, [
    configureTips,
    tab,
    loading,
    homeConfirmed,
    homeKnown,
    signingIn,
    announcement.checked,
    prompt,
    turn,
    guideWaiting,
    importStepPending,
    csvGuideOpen,
    homeGuideShown,
    home.editing,
    toastActive,
    unlockSpotlightOpen,
    moreRewards,
    finishPopupOpen,
    completionRecords.length,
    workoutSaveBlocked,
    finishedQueue.items.length,
    restEndsAt,
    dashboard?.history?.total_workouts,
    workouts,
  ]);

  function openSharedProfile(
    profile: Pick<SharedProfileSummary, 'id' | 'display_name'> & { is_you?: boolean },
    workout?: LinkedWorkout,
  ) {
    if (profile.id === user?.id) {
      // One of your own exercises opens in History, in its workout, as Home's links do.
      if (workout?.movementId) {
        openSavedWorkout(workout.id, workout.exerciseId ?? null, workout.movementId);
      } else {
        setTab('profile');
      }
      return;
    }
    setSharedProfile((current) => ({
      id: profile.id,
      name: profile.is_you ? 'Your shared profile' : profile.display_name,
      opened: (current?.opened ?? 0) + 1,
      workout,
    }));
    setTab('shared-profile');
  }

  function openSharingSettings() {
    // Settings search's index is only needed here, so it is not part of the opening download.
    void import('./settingsSearchIndex').then(({ SETTINGS_DESTINATIONS }) => {
      const destination = SETTINGS_DESTINATIONS.find((entry) => entry.id === 'sharing');
      if (destination) openSetting(destination);
    });
  }

  /** Opens Training at a section; a cardio exercise's id opens its page in Exercises, as a lift's. */
  function openHistorySection(section: HistorySection, exerciseId: string | null = null) {
    if (section === 'history') {
      setHistoryOpenId(null);
      setHistoryMovementId(null);
      setTab(section);
      return;
    }
    const opener = currentTabRef.current;
    const another = opener === 'progress' && viewsRef.current.progress !== undefined;
    // One exercise after another still goes back to where the first was opened.
    if (!another) setExerciseOpener(opener);
    if (exerciseId !== null) openPage('progress', exerciseId);
    else setTab(section);
    showExercise(exerciseId, opener === 'progress');
  }

  function openSavedWorkout(
    workoutId: string,
    exerciseId: string | null,
    movementId: string | null = null,
  ) {
    setHistoryOpenId(workoutId);
    setHistoryExerciseId(exerciseId);
    setHistoryMovementId(movementId);
    setHistoryOpenCount((count) => count + 1);
    setTab('history');
  }

  async function openMuscleWorkout(contribution: WeeklyMuscleContribution) {
    if (contribution.workout_id === muscleSets.workoutId) {
      if (activeWorkoutStartedAt !== null) setTab('log');
      else showToast({ message: 'This workout is waiting to sync.', variant: 'warning' });
      return;
    }
    if (isPendingWorkoutId(contribution.workout_id)) {
      if (shownWorkouts.some((workout) => workout.id === contribution.workout_id))
        openSavedWorkout(contribution.workout_id, contribution.exercise_id);
      else showToast({ message: 'This workout is waiting to sync.', variant: 'warning' });
      return;
    }
    if (
      !workouts.some(
        (workout) =>
          workout.id === contribution.workout_id &&
          workout.movements.some(
            (movement) =>
              movement.id === contribution.movement_id &&
              movement.exercise.id === contribution.exercise_id,
          ),
      )
    ) {
      // The dashboard can refresh before the local workout snapshot catches up.
      const snapshot = await api.listOlderHistory(
        contribution.workout_date,
        contribution.workout_date,
      );
      const workout = snapshot.workouts.find((item) => item.id === contribution.workout_id);
      if (!workout)
        throw new Error('That workout is no longer available. Refresh Home and try again.');
      if (
        !workout.movements.some(
          (movement) =>
            movement.id === contribution.movement_id &&
            movement.exercise.id === contribution.exercise_id,
        )
      ) {
        throw new Error('That exercise has changed. Refresh Home and try again.');
      }
      setWorkouts((current) => newestFirst(withWorkout(current, workout)));
    }
    openSavedWorkout(contribution.workout_id, contribution.exercise_id, contribution.movement_id);
  }

  /** Opens a workout another screen asked for (an unlock's link), loading it when it is older. */
  async function openRequestedWorkout({ workoutId, workoutDate }: SavedWorkoutRequest) {
    if (!workouts.some((workout) => workout.id === workoutId)) {
      try {
        const snapshot = await api.listOlderHistory(workoutDate, workoutDate);
        const workout = snapshot.workouts.find((item) => item.id === workoutId);
        if (!workout) throw new Error('That workout is no longer available.');
        setWorkouts((current) => newestFirst(withWorkout(current, workout)));
      } catch (reason) {
        showToast({
          message: reason instanceof Error ? reason.message : 'Could not open that workout.',
          variant: 'error',
        });
        return;
      }
    }
    openSavedWorkout(workoutId, null);
  }

  const openRequestedWorkoutRef = useRef(openRequestedWorkout);
  openRequestedWorkoutRef.current = openRequestedWorkout;
  // The collection's unlock links open the workout that earned the border or badge.
  useEffect(
    () => onSavedWorkoutRequested((request) => void openRequestedWorkoutRef.current(request)),
    [],
  );

  function accountHeaderActions(active: boolean) {
    return user ? (
      <AccountHeaderActions
        active={active}
        profile={user}
        openFeedback={openFeedback}
        onOpenProfile={() => setTab('profile')}
      />
    ) : undefined;
  }

  return (
    <AppContentProviders
      exercises={exercises}
      updatePartialSets={updateExercisePartialSets}
      settingsJump={settingsJump}
      openSetting={openSetting}
    >
      <div
        className={`tracker-app${showTabBar ? ' has-tab-bar' : ''}${tab === 'log' && !editingWorkout ? ' has-compact-logger' : ''}${appUpdates.available ? ' has-app-update' : ''}`}
      >
        {appUpdates.available && (
          <AppUpdateBanner
            version={appUpdates.availableRelease?.version}
            required={appUpdates.required}
            refreshing={appUpdates.refreshing}
            error={appUpdates.refreshError}
            onRefresh={() => void appUpdates.refresh()}
          />
        )}
        <OfflineNotice
          waiting={{
            workouts: finishedQueue.items.length,
            checkIns: bodyMeasurementSync.pending,
          }}
        />
        {prompt === 'release' && (
          <ReleaseAnnouncement
            updateCheck={<AppUpdateCheck {...updateCheck} inDialog />}
            onClose={announcement.dismiss}
          />
        )}
        {prompt === 'tour' && (
          <AppGuide
            videosAllowed={videosAllowed}
            onNavigate={openGuideScreen}
            onClose={() => {
              if (user) finishAppTour(user.id);
              if (guideWaiting) setImportStepPending(true);
              setGuideWaiting(false);
              setGuideRequested(false);
              homeScreenGuide.dismiss();
              setTab(guideReturnTab.current ?? 'dashboard', 'tab');
              guideReturnTab.current = null;
            }}
          />
        )}
        {prompt === 'import' && (
          <ImportHistoryPrompt
            onSkip={() => {
              if (user) finishAppGuide(user.id);
              setImportStepPending(false);
            }}
            onContinue={() => {
              if (user) finishAppGuide(user.id);
              setImportStepPending(false);
              setCsvGuideOpen(true);
              openPage('settings', 'data');
            }}
          />
        )}
        {homeGuideShown && <HomeScreenGuide onClose={homeScreenGuide.dismiss} />}
        {user && (
          <WeeklyReviewPrompt
            userId={user.id}
            enabled={turn === 'weekly-review'}
            shownElsewhere={appNotices.notices?.weekly_review_seen ?? null}
            onWaiting={setWeeklyReviewWaiting}
            onShown={(weekStart) => appNotices.record({ weekly_review_seen: weekStart })}
            onOpenChange={setWeeklyReviewOpen}
            dashboard={dashboard}
            muscleWeeks={reviewMuscleWeeks}
            workouts={workouts}
            records={personalRecords}
            measurements={measurements}
            today={localDate()}
            onOpenProgress={(exerciseId) => openHistorySection('progress', exerciseId ?? null)}
            onOpenCardio={() => openHistorySection('history')}
            onOpenBody={() => setTab('body')}
          />
        )}
        {/* An open sheet, dialog or menu closes first; the next swipe changes screen. */}
        <EdgeSwipeBack
          onBack={() => closeTopOverlay() || navigateBack()}
          enabled={canNavigateBack}
        />
        <BackgroundActivityBar label={backgroundActivityLabel} />
        {finishPopupOpen && (
          <>
            <FinishedWorkoutPopup
              key={finishSummary.finishedAt}
              summary={finishSummary}
              onClose={() => rememberFinish(null)}
              onOpenWorkout={() => {
                rememberFinish(null);
                if (finishedSaved) openSavedWorkout(finishedSaved.id, null);
                else openHistorySection('history');
              }}
              onShare={finishedSaved ? () => setFinishShareOpen(true) : undefined}
              waiting={Boolean(finishedWaiting)}
              onResume={
                finishedSaved && !workoutSaveBlocked && activeWorkoutStartedAt === null
                  ? () => resumeWorkout(finishedSaved)
                  : undefined
              }
              onCompareMachines={(exerciseId) => {
                rememberFinish(null);
                setMachineWeightsFor(exerciseId);
                openHistorySection('progress', exerciseId);
              }}
              onNotice={showToast}
            />
            {finishShareOpen && finishedSaved && (
              <WorkoutShareCard
                workout={finishedSaved}
                records={finishSummary.records?.length ?? 0}
                onClose={() => setFinishShareOpen(false)}
              />
            )}
          </>
        )}
        {/* New borders and badges, after a save; a workout's wait until its pop-up closes. */}
        <UnlockCelebrations
          revision={dataRevision}
          mayAsk={rewardsMayAsk}
          ready={turn === 'earned-reward' || turn === 'reward'}
          onWaiting={setRewardsWaiting}
          onOpenChange={setUnlockSpotlightOpen}
          onMoreRewards={setMoreRewards}
        />
        {/* Reads the Collection ahead, so it opens on a copy without waiting. */}
        <CollectionPrefetch
          account={user?.id ?? null}
          revision={dataRevision}
          ready={!loading && !signingIn && sessionConfirmed && homeConfirmed}
        />
        {/* Records first, then the rewards they earned: neither covers the other. */}
        {completionRecords.length > 0 && !unlockSpotlightOpen && (
          <Toast
            id={completionRecords.map((record) => record.id).join()}
            variant="celebrate"
            message={
              cardioCelebration?.message ??
              `${completionRecords.length} new PR${completionRecords.length === 1 ? '' : 's'}`
            }
            lines={
              cardioCelebration?.lines ??
              completionRecords.map((record) => ({
                title: record.exercise_name ?? 'Personal record',
                detail: completionRecordDetail(record, weightUnit),
              }))
            }
            action={
              cardioCelebration && shareReminder
                ? {
                    label: 'Share card',
                    run: () => {
                      setCardioShare({
                        workout: cardioCelebration.workout,
                        records: completionRecords.length,
                      });
                      setCompletionRecords([]);
                    },
                  }
                : undefined
            }
            dismissLabel="Close personal record summary"
            onDismiss={() => setCompletionRecords([])}
          />
        )}
        {cardioShare && <WorkoutShareCard {...cardioShare} onClose={() => setCardioShare(null)} />}
        {restAlertReminderOpen && <RestAlertReminder onClose={closeRestAlertReminder} />}
        {lostSplit?.shown && lostSplit.account === user?.id && (
          <Toast
            message={lostSplit.message}
            variant="error"
            stays
            action={{ label: 'Edit split', run: lostSplit.edit }}
            dismissLabel="Dismiss and discard the split's changes"
            onDismiss={() => setLostSplit(null)}
            onTimeout={() => setLostSplit({ ...lostSplit, shown: false })}
          />
        )}
        {tipBlocksOpen && (
          <TrainingBlockDialog
            start="new"
            onClose={() => setTipBlocksOpen(false)}
            onNotice={showToast}
          />
        )}
        <SetupGuideHost workouts={workouts} />
        {home.editing && (
          <HomeEditGuard home={home} guard={homeEditGuardRef} onBack={navigateBack} />
        )}
        {conflictPrompt.dialog}
        {workoutDeletion.pending && (
          <Toast
            id={workoutDeletion.pending.id}
            message="Workout deleted"
            duration="important"
            action={{ label: 'Undo', run: workoutDeletion.undo }}
            dismissLabel="Dismiss workout deleted notification"
            onDismiss={workoutDeletion.flush}
            onTimeout={workoutDeletion.flush}
          />
        )}

        {nestedHeader && (
          <OverlayScreenHeader
            title={nestedHeader.title}
            subtitle={nestedHeader.subtitle}
            onBack={tab === 'settings' && settingsGroup ? closePage : navigateBack}
            backLabel={tab === 'settings' && settingsGroup ? 'All settings' : undefined}
            actions={tab !== 'settings' ? <SettingsButton onClick={openAllSettings} /> : undefined}
          />
        )}

        <main
          ref={contentRef}
          className={`tracker-content ${tab === 'videos' ? 'video-content' : ''} ${nestedHeader || (tab === 'log' && !liveSheetOpen) ? 'with-overlay-header' : ''}`}
          data-nav-direction={navDirection}
        >
          {isMainTabScreen(tab) &&
            !(tab === 'dashboard' && home.editing) &&
            !stillOpening &&
            !workoutSaving && (
              <PullRefresh key={activeMainTab} content={contentRef} onRefresh={refreshScreen} />
            )}
          {tab !== 'log' &&
            finishedQueue.items.map((finished) => {
              const key = finishedWorkoutKey(finished);
              const refusal = finishedQueue.refusals[key];
              // Routine sends and offline retries stay quiet; only actionable failures need a card.
              if (refusal === undefined && !finishedQueue.outdated) return null;
              return (
                <PendingWorkoutSaveCard
                  key={key}
                  completion={finished.pendingSave}
                  saving={finishedQueue.sendingKey === key}
                  error={refusal ?? (finishedQueue.outdated ? OUTDATED_CLIENT_MESSAGE : null)}
                  onRetry={finishedQueue.retry}
                  onDiscard={() => {
                    if (!finishedQueue.discard(key)) return;
                    showToast('Workout discarded.');
                    const { workoutId, payload } = finished.pendingSave;
                    const summary = finishSummaryRef.current;
                    if (
                      summary &&
                      finishSummaryIsFor(summary, {
                        id: workoutId,
                        client_session_id: payload.client_session_id,
                      })
                    )
                      rememberFinish(null);
                  }}
                  reviewBlocked={activeWorkoutStartedAt !== null}
                  onKeepMine={
                    finishedQueue.conflicts.has(key)
                      ? () => void finishedQueue.keepMine(key)
                      : undefined
                  }
                  onReview={
                    refusal === undefined
                      ? undefined
                      : () => {
                          if (activeWorkoutStartedAt !== null) return;
                          const draft = finishedQueue.review(key);
                          if (!draft) return;
                          rememberFinish(null);
                          setActiveWorkoutStartedAt(draft.startedAt);
                          setResumingWorkoutId(draft.resumingWorkoutId ?? null);
                          setWorkoutStartDate(draft.workoutDate);
                          setTab('log');
                        }
                  }
                />
              );
            })}
          {bodyMeasurementSync.pending > 0 && (
            <section
              className="pulse-card pending-workout-save body-check-in-sync"
              aria-label="Check-in sync"
              role="status"
            >
              <strong>
                {bodyMeasurementSync.pending}{' '}
                {bodyMeasurementSync.pending === 1 ? 'check-in' : 'check-ins'} saved locally
              </strong>
              {bodyMeasurementSync.error ? (
                <>
                  <p className="error">{bodyMeasurementSync.error}</p>
                  <button
                    type="button"
                    className="pulse-button secondary small"
                    onClick={bodyMeasurementSync.retry}
                  >
                    Retry sync
                  </button>
                </>
              ) : (
                <span className="badge">Waiting to sync</span>
              )}
            </section>
          )}
          {stillOpening &&
            tab !== 'dashboard' &&
            tab !== 'videos' &&
            tab !== 'social' &&
            tab !== 'profile' &&
            tab !== 'shared-profile' &&
            tab !== 'admin' && (
              <ScreenSkeleton
                screen={sectionFromTab !== null ? 'training' : tab === 'body' ? 'body' : undefined}
              />
            )}
          {(tab === 'dashboard' || liveSheetOpen || visitedTabs.has('dashboard')) && (
            <CachedTabPanel
              active={tab === 'dashboard' || liveSheetOpen}
              inert={liveSheetOpen}
              quietWhileHidden
            >
              {homeUnknown ? (
                <TodaySkeleton />
              ) : (
                <TodayScreen
                  home={home}
                  data={shownDashboard}
                  muscleSets={muscleSets}
                  workouts={shownWorkouts}
                  measurements={measurements}
                  personalRecords={personalRecords}
                  homeReads={homeReadsView}
                  categoryColors={workoutTypeColors}
                  workoutStartedAt={activeWorkoutStartedAt}
                  liveWorkoutName={liveWorkoutSummary?.name || activeDraft?.name || null}
                  onResumeWorkout={resumeLiveWorkout}
                  workoutSaving={workoutSaveBlocked}
                  todayBodyweight={todayMeasurement?.weight_kg ?? null}
                  todayBodyFat={todayMeasurement?.body_fat_pct ?? null}
                  onSaveBodyFat={(bodyFat) =>
                    withBackgroundActivity('Saving body fat…', async () => {
                      const undo = await saveBodyFatCheckIn(
                        todayMeasurement ?? null,
                        localDate(),
                        bodyFat,
                      );
                      setMeasurements(await api.localBodyMeasurements());
                      return async () => {
                        await withBackgroundActivity('Undoing check-in…', async () => {
                          await undo();
                          setMeasurements(await api.localBodyMeasurements());
                        });
                      };
                    })
                  }
                  onSaveBodyweight={(weight, bodyFat) =>
                    withBackgroundActivity('Saving measurement…', async () => {
                      const undo = await saveBodyweightCheckIn(
                        todayMeasurement ?? null,
                        localDate(),
                        weight,
                        bodyFat,
                      );
                      setMeasurements(await api.localBodyMeasurements());
                      return async () => {
                        await withBackgroundActivity('Undoing check-in…', async () => {
                          await undo();
                          setMeasurements(await api.localBodyMeasurements());
                        });
                      };
                    })
                  }
                  onStartTemplate={startTemplate}
                  onStartEmpty={() => startWorkout()}
                  onStartRecommended={() => startUpNext('home')}
                  onEditSplit={editActiveSplit}
                  upNext={recommendation}
                  upNextDone={homeUpNextDone}
                  onSkipSplitDay={
                    splitSkip && !homeUpNextDone ? () => void skipSplitDay() : undefined
                  }
                  skippingSplitDay={splitMoving}
                  onOpenHistory={() => openHistorySection('history')}
                  onOpenWorkout={openMuscleWorkout}
                  onOpenProgress={(exerciseId) =>
                    openHistorySection('progress', exerciseId ?? null)
                  }
                  onOpenCardio={() => openHistorySection('history')}
                  onOpenBody={() => setTab('body')}
                  onOpenSettings={openAllSettings}
                  onOpenVideos={videosAllowed ? () => setTab('videos') : undefined}
                  onOpenProfile={user ? () => setTab('profile') : undefined}
                  profileLabel={user?.display_name}
                  profilePhotoUrl={user?.profile_photo_url}
                  profile={user ?? undefined}
                  accountActions={accountHeaderActions(tab === 'dashboard')}
                  openFeedback={openFeedback}
                  friendsActivity={
                    user ? (
                      <FriendsActivityCard
                        active={tab === 'dashboard'}
                        onOpenFriend={openSharedProfile}
                        onOpenFriends={() => setTab('social')}
                        onChooseSharing={openSharingSettings}
                      />
                    ) : undefined
                  }
                  exerciseSummaries={exerciseLibrary.summaries}
                  exercises={exercises}
                  dataRevision={dataRevision}
                  active={tab === 'dashboard'}
                  onOpenFriend={openSharedProfile}
                  onOpenSocial={() => setTab('social')}
                  onChooseSharing={openSharingSettings}
                  calendar={
                    <InteractiveWorkoutCalendar
                      entries={shownDashboard?.heatmap ?? []}
                      workouts={shownWorkouts}
                      olderHistory={olderHistoryProps}
                      split={shownDashboard?.training_split}
                      categoryColors={workoutTypeColors}
                      activeWorkout={activeWorkoutStartedAt !== null}
                      activeWorkoutDate={activeWorkoutDate}
                      onResumeWorkout={() => setTab('log')}
                      onEditWorkout={editWorkout}
                      onOpenWorkout={(workout) => openSavedWorkout(workout.id, null)}
                      onStartWorkout={startOnDay}
                      onReplaceActiveWorkout={replaceOnDay}
                      onEditSplit={editActiveSplit}
                    />
                  }
                  thisWeek={
                    <InteractiveWorkoutCalendar
                      entries={shownDashboard?.heatmap ?? []}
                      weekStartDay={weekStartDayFrom(
                        shownDashboard?.weekly_sets?.week_start ??
                          shownDashboard?.zone2?.week_start,
                      )}
                      workouts={shownWorkouts}
                      split={shownDashboard?.training_split}
                      categoryColors={workoutTypeColors}
                      activeWorkout={activeWorkoutStartedAt !== null}
                      activeWorkoutDate={activeWorkoutDate}
                      onResumeWorkout={() => setTab('log')}
                      onEditWorkout={editWorkout}
                      onOpenWorkout={(workout) => openSavedWorkout(workout.id, null)}
                      onStartWorkout={startOnDay}
                      onReplaceActiveWorkout={replaceOnDay}
                      onEditSplit={editActiveSplit}
                    />
                  }
                />
              )}
            </CachedTabPanel>
          )}
          {!stillOpening && (activeWorkoutStartedAt !== null || editingWorkout !== null) && (
            <CachedTabPanel active={tab === 'log'}>
              <LiveWorkoutSheet
                active={tab === 'log'}
                enabled={!editingWorkout}
                onMinimise={() => {
                  setActivePartnerId(null);
                  setTab('dashboard');
                }}
              >
                {(() => {
                  const activePartnerIndex =
                    !editingWorkout && activePartnerId
                      ? trainTogether.partners.findIndex(
                          (partner) =>
                            partner.user_id === activePartnerId && partner.workout !== null,
                        )
                      : -1;
                  const activePartner =
                    activePartnerIndex >= 0 ? trainTogether.partners[activePartnerIndex] : null;
                  return (
                    <>
                      {activePartner && (
                        <TrainTogetherPartnerView
                          partner={activePartner}
                          palette={trainPalettes[activePartnerIndex] ?? trainPalettes[0]}
                          syncState={trainTogether.partnerSyncStates[activePartner.user_id]}
                          acknowledgedDraft={
                            trainTogether.partnerAcknowledgedDrafts[activePartner.user_id]
                          }
                          conflictCount={
                            trainTogether.partnerConflictCounts[activePartner.user_id] ?? 0
                          }
                          extraExercises={
                            trainTogether.partnerExercisesByUser[activePartner.user_id]
                          }
                          viewerAddedMovementKeys={
                            trainTogether.viewerAddedMovements[activePartner.user_id]
                          }
                          weightUnit={weightUnit}
                          onEdit={(change, added) =>
                            trainTogether.editPartnerWorkout(activePartner.user_id, change, added)
                          }
                          onRetry={() => trainTogether.retryPartnerSync(activePartner.user_id)}
                          onRegisterExercises={(list) =>
                            trainTogether.registerPartnerExercises(activePartner.user_id, list)
                          }
                          onBackToMine={() => setActivePartnerId(null)}
                        />
                      )}
                      <div hidden={activePartner !== null}>
                        {workoutCatalogueReady ? (
                          <WorkoutBrowser
                            key={
                              editingWorkout
                                ? `edit-${editingWorkout.id}`
                                : liveLoggerSession.current
                                  ? loggerSessionKey(liveLoggerSession.current)
                                  : `active-${workoutStartDate}`
                            }
                            workouts={workouts}
                            initialWorkout={editingWorkout}
                            resumedWorkoutId={resumingWorkoutId}
                            hasOlder={olderHistoryAvailable}
                            resumeRequest={editingWorkout ? undefined : workoutResumeRequest}
                          >
                            {(navigation, viewedWorkout) => (
                              <WorkoutLogger
                                key={viewedWorkout?.id ?? 'original'}
                                exercises={exercises}
                                restoredDraftMovements={restoredDraftMovements}
                                recommendation={recommendation ?? null}
                                trainingSplit={dashboard?.training_split ?? null}
                                template={workoutTemplate}
                                startCategory={workoutStartCategory}
                                startType={workoutStartType}
                                initialDate={workoutStartDate}
                                initialWorkout={viewedWorkout ?? editingWorkout}
                                readOnly={Boolean(viewedWorkout)}
                                navigation={navigation}
                                resumingWorkout={viewedWorkout ? null : resumingWorkout}
                                currentBodyweight={
                                  viewedWorkout
                                    ? savedWorkoutBodyweight(viewedWorkout)
                                    : savedWorkoutBodyweight(editingWorkout ?? resumingWorkout)
                                }
                                measurements={measurements}
                                historicalWorkouts={workouts}
                                historyMissing={missingRead(homeReads, 'workouts')}
                                historyBaselines={historyBaselines}
                                restTimerEnabled={restTimerEnabled}
                                showRestTimes={showRestTimes}
                                weeklySets={
                                  viewedWorkout || editingWorkout
                                    ? undefined
                                    : muscleSets.weeklySets
                                }
                                categoryColors={workoutTypeColors}
                                onExerciseHistory={(exerciseId) =>
                                  openHistorySection('progress', exerciseId)
                                }
                                onMachineWeightsSaved={() => void refreshAfterMutation()}
                                onEditSplit={
                                  editingWorkout || viewedWorkout ? undefined : editActiveSplit
                                }
                                onExerciseFavorite={updateExerciseFavorite}
                                onCreateExercise={createExercise}
                                onSave={saveWorkout}
                                onShow={resumeLiveWorkout}
                                activeStartedAt={activeWorkoutStartedAt}
                                onRestTimerChange={
                                  editingWorkout || viewedWorkout ? undefined : setRestEndsAt
                                }
                                onRestDoneChange={
                                  editingWorkout || viewedWorkout ? undefined : setRestDoneAt
                                }
                                restGoRequest={restGoRequest}
                                screenVisible={tab === 'log'}
                                inForeground={activePartner === null}
                                onLiveSummaryChange={setLiveWorkoutSummary}
                                onClose={navigateBack}
                                workoutEditGuard={
                                  editingWorkout && !viewedWorkout ? workoutEditGuardRef : undefined
                                }
                                unsavedEdit={
                                  editingWorkout && !viewedWorkout ? unsavedEditRef : undefined
                                }
                                saveNote={
                                  trainJoinWaiting && editingWorkout && !viewedWorkout
                                    ? trainJoinWaits(trainTogether.session, editingWorkoutSaving)
                                    : undefined
                                }
                                trainTogether={
                                  !editingWorkout && !viewedWorkout ? trainTogether : undefined
                                }
                                trainPalettes={
                                  !editingWorkout && !viewedWorkout ? trainPalettes : undefined
                                }
                                onOpenTrainSheet={
                                  !editingWorkout && !viewedWorkout ? openTrainSheet : undefined
                                }
                                onLogForPartner={
                                  !editingWorkout && !viewedWorkout ? setActivePartnerId : undefined
                                }
                                onLeaveTrainSession={
                                  !editingWorkout && !viewedWorkout
                                    ? handleLeaveTrainSession
                                    : undefined
                                }
                                onDelete={() => {
                                  if (workoutSaveBlocked) return;
                                  if (editingWorkout) {
                                    deleteWorkout(editingWorkout);
                                    leaveWorkoutEditor();
                                  } else discardActiveWorkout();
                                  setEditingWorkout(null);
                                }}
                              />
                            )}
                          </WorkoutBrowser>
                        ) : activeDraft && exerciseCatalogue.loaded ? (
                          <WorkoutRecovery
                            draft={activeDraft}
                            exercises={exercises}
                            workouts={workouts}
                            weightUnit={weightUnit}
                            onExercises={setExercises}
                            onExerciseFavorite={updateExerciseFavorite}
                            onCreateExercise={createExercise}
                            onDiscard={() => {
                              setRestEndsAt(null);
                              setRestDoneAt(null);
                              discardActiveWorkout();
                            }}
                            onBack={navigateBack}
                          />
                        ) : (
                          <section className="logger-screen content-page" aria-live="polite">
                            <OverlayScreenHeader
                              title={activeDraft ? 'Workout recovery' : 'Workout unavailable'}
                              subtitle={
                                activeDraft
                                  ? 'Your workout is saved on this device'
                                  : 'Load your exercise library to start'
                              }
                              onBack={navigateBack}
                            />
                            <p>
                              {exerciseCatalogue.error
                                ? 'Your exercises could not be loaded.'
                                : activeDraft
                                  ? 'Some exercises in your saved workout are not available yet.'
                                  : 'Your exercises are still loading.'}{' '}
                              {activeDraft
                                ? 'Your saved workout is safe on this device. Reload the exercises to resume it.'
                                : 'Reload the exercises to start your workout.'}
                            </p>
                            {exerciseCatalogue.error && <p>{exerciseCatalogue.error}</p>}
                            <button
                              type="button"
                              className="pulse-button secondary block"
                              onClick={() =>
                                void refreshData({ activityLabel: 'Reloading exercises…' })
                              }
                            >
                              Retry loading exercises
                            </button>
                          </section>
                        )}
                      </div>
                    </>
                  );
                })()}
              </LiveWorkoutSheet>
            </CachedTabPanel>
          )}
          {!stillOpening && (tab === 'body' || visitedTabs.has('body')) && (
            <CachedTabPanel active={tab === 'body'} quietWhileHidden>
              <BodyCompositionScreen
                dataRevision={dataRevision}
                measurements={measurements}
                homeReads={homeReadsView}
                onSave={saveMeasurement}
                onDelete={deleteMeasurement}
                onDataChange={refreshAfterMutation}
                trendPreference={bodyTrendPreference}
                goalRequest={bodyGoalRequest}
                onOpenSettings={openAllSettings}
                accountActions={accountHeaderActions(tab === 'body')}
              />
            </CachedTabPanel>
          )}
          {!stillOpening && historyGroupVisited && (
            <CachedTabPanel active={sectionFromTab !== null} quietWhileHidden>
              <HistoryScreen
                exerciseLibrary={exerciseLibrary}
                dataRevision={dataRevision}
                key={`${historyOpenId ?? 'history'}-${historyMovementId ?? 'any'}-${historyOpenCount}`}
                workouts={shownWorkouts}
                homeReads={homeReadsView}
                syncingWorkoutIds={syncingWorkoutIds}
                deletingWorkoutId={deletingWorkoutId}
                categoryColors={workoutTypeColors}
                measurements={measurements}
                exercises={exercises}
                onEdit={editWorkout}
                onResume={resumeWorkout}
                onRepeat={startTemplate}
                startingWorkoutId={startingWorkoutId}
                onDelete={deleteWorkout}
                personalRecords={personalRecords}
                onDataChange={refreshAfterMutation}
                onSaveCardio={finishedQueue.queueCardio}
                onWorkoutDeleted={(id) => {
                  const workout = workouts.find((item) => item.id === id);
                  if (workout)
                    confirmedSaves.confirmDeletion(workout, refreshGenerationRef.current);
                }}
                onExerciseSaved={(change) => {
                  setExercises(change.exercises);
                  setWorkouts(change.workouts);
                }}
                initialOpenId={historyOpenId}
                onCreateExercise={createExercise}
                section={historySection}
                onSectionChange={(section, opened) => setTab(section, opened ? 'open' : 'replace')}
                onOpenSettings={openAllSettings}
                accountActions={accountHeaderActions(sectionFromTab !== null)}
                onOpenExercise={(exerciseId) => openHistorySection('progress', exerciseId)}
                onExerciseOpened={(exerciseId) => {
                  setExerciseOpener(undefined);
                  openPage('progress', exerciseId);
                }}
                onExerciseShown={noteExerciseShown}
                showExercise={showExerciseRef}
                onLeaveExercise={leaveExercise}
                exerciseBackLabel={
                  exerciseOpener === 'log'
                    ? 'Back to workout'
                    : exerciseOpener === undefined || exerciseOpener === 'progress'
                      ? 'Back to exercises'
                      : 'Go back'
                }
                onOpenMember={openSharedProfile}
                onOpenWorkout={openSavedWorkout}
                initialExerciseId={historyExerciseId}
                openMachineWeights={
                  machineWeightsFor !== null && machineWeightsFor === historyExerciseId
                }
                onMachineWeightsOpened={() => setMachineWeightsFor(null)}
                rootRequest={tabRootRequest}
                initialMovementId={historyMovementId}
                weekStartDay={weekStartDayFrom(dashboard?.weekly_sets?.week_start)}
                cardioTotal={shownDashboard?.total_cardio_sessions ?? null}
                cardioDates={shownDashboard?.cardio_dates_without_workout}
                heatmap={shownDashboard?.heatmap ?? []}
                trainingSplit={shownDashboard?.training_split ?? null}
                historySummary={shownDashboard?.history ?? null}
                hasCardio={(shownDashboard?.total_cardio_sessions ?? 0) > 0}
                olderHistory={olderHistoryProps}
                activeWorkout={activeWorkoutStartedAt !== null}
                activeWorkoutDate={activeWorkoutDate}
                onResumeWorkout={() => setTab('log')}
                onStartWorkout={startOnDay}
                onReplaceActiveWorkout={replaceOnDay}
                onEditSplit={editActiveSplit}
                cardioTrendRequest={cardioTrendRequest}
              />
            </CachedTabPanel>
          )}
          {!stillOpening && tab === 'split' && (
            <TrainingSplitEditor
              key={splitDestination.opened}
              initialRoutineId={splitDestination.routineId}
              editActive={splitDestination.edit}
              leaveGuard={splitEditGuardRef}
              saveHold={splitSaveHoldRef}
              draft={splitDestination.draft}
              onSaveLost={offerSplitDraft}
              onChanged={(id) =>
                setLostSplit((lost) => (lost && lost.splitId === id ? null : lost))
              }
              onEditedActive={(message, next) => {
                if (message) showToast(message);
                if (next) next();
                // A save that finishes after moving on leaves the screen now open alone.
                else if (currentTabRef.current === 'split') navigateBack();
              }}
              onSaved={async () => {
                await refreshData({ silent: true, activityLabel: null });
              }}
            />
          )}
          {!stillOpening && (tab === 'settings' || visitedTabs.has('settings')) && (
            <CachedTabPanel active={tab === 'settings'} quietWhileHidden>
              <SettingsScreen
                exercises={exercises}
                active={tab === 'settings'}
                selectedGroup={settingsGroup}
                onSelectGroup={openSettingsPage}
                onOpenSplit={openSplitSchedule}
                splitName={
                  homeReads.dashboard === 'shown'
                    ? (dashboard?.recommendation?.split_name ?? null)
                    : '–'
                }
                guideActive={prompt === 'tour'}
                workouts={workouts}
                historySummary={historySummary}
                measurements={measurements}
                restTimerEnabled={restTimerEnabled}
                onRestTimerEnabledChange={updateRestTimerPreference}
                showRestTimes={showRestTimes}
                onShowRestTimesChange={updateRestTimesPreference}
                bodyTrendPreference={bodyTrendPreference}
                onBodyTrendPreferenceChange={updateBodyTrendPreference}
                onImportWorkouts={importWorkoutCsv}
                onUndoImport={undoWorkoutImport}
                csvGuideOpen={csvGuideOpen}
                onCsvGuideOpenChange={setCsvGuideOpen}
                onDeleteSamples={deleteSampleData}
                onRestoreArchive={restoreAccountArchive}
                onDataChange={refreshAfterMutation}
                account={user}
                onOpenProfile={() => setTab('profile')}
                openFeedback={openFeedback}
                onOpenAdmin={isAdmin ? () => setTab('admin') : undefined}
                releaseVersion={CLIENT_VERSION}
                onOpenReleaseNotes={announcement.show}
                updateCheck={<AppUpdateCheck {...updateCheck} />}
                onOpenHomeScreenGuide={homeScreenGuide.show}
                onOpenAppGuide={() => {
                  guideReturnTab.current = tab;
                  setGuideRequested(true);
                }}
              />
            </CachedTabPanel>
          )}
          {/* Like the exercise library, Social loads in the background alongside Home's data. */}
          {user && (
            <CachedTabPanel active={tab === 'social'} quietWhileHidden>
              <SocialScreen
                active={tab === 'social'}
                preload
                account={user}
                openFeedback={openFeedback}
                onOpenProfile={openSharedProfile}
                onOpenOwnProfile={() => setTab('profile')}
                onChooseSharing={openSharingSettings}
                onOpenSettings={openAllSettings}
              />
            </CachedTabPanel>
          )}
          {user && (
            <CachedTabPanel active={tab === 'profile'} quietWhileHidden>
              <ProfileScreen
                key={user.id}
                onOpenSplits={openSplits}
                dataRevision={dataRevision}
                workouts={loading ? null : workouts}
                active={tab === 'profile'}
                openCollection={collectionToOpen}
                onCollectionClosed={() => setCollectionToOpen(null)}
                preloadReady={startupRefreshed}
                onChooseSharing={openSharingSettings}
                renderWorkouts={(props) => (
                  <SharedWorkoutHistory
                    {...props}
                    categoryColors={workoutTypeColors}
                    weekStartDay={weekStartDayFrom(dashboard?.weekly_sets?.week_start)}
                  />
                )}
              />
            </CachedTabPanel>
          )}
          {user &&
            sharedProfile &&
            (tab === 'shared-profile' || visitedTabs.has('shared-profile')) && (
              <CachedTabPanel active={tab === 'shared-profile'} quietWhileHidden>
                <SharedProfileScreen
                  key={`${sharedProfile.id}-${sharedProfile.opened}`}
                  onOpenSplits={openSplits}
                  profileId={sharedProfile.id}
                  targetWorkout={sharedProfile.workout}
                  invite={sharedProfile.invite}
                  onLoaded={(profile) =>
                    setSharedProfile((current) =>
                      current?.invite && current.id === profile.id
                        ? { ...current, name: profile.display_name }
                        : current,
                    )
                  }
                  onChooseSharing={openSharingSettings}
                  renderWorkouts={(props) => (
                    <SharedWorkoutHistory
                      {...props}
                      categoryColors={workoutTypeColors}
                      weekStartDay={weekStartDayFrom(dashboard?.weekly_sets?.week_start)}
                    />
                  )}
                />
              </CachedTabPanel>
            )}
          {isAdmin && (tab === 'admin' || visitedTabs.has('admin')) && (
            <CachedTabPanel active={tab === 'admin'}>
              <AdminScreen active={tab === 'admin'} />
            </CachedTabPanel>
          )}
          {videosAllowed && (tab === 'videos' || visitedTabs.has('videos')) && (
            <CachedTabPanel active={tab === 'videos'}>
              <VideoUpload />
            </CachedTabPanel>
          )}
        </main>

        {showTabBar && (
          <AppTabBar
            liveSummary={liveWorkoutSummary}
            inert={liveSheetOpen}
            homeLayout={home}
            active={liveSheetOpen ? 'dashboard' : activeMainTab}
            workoutStartedAt={activeWorkoutStartedAt}
            restEndsAt={restEndsAt}
            restDoneAt={restDoneAt}
            workoutSaving={workoutSaveBlocked}
            onSelect={selectMainTab}
            onStart={() => {
              if (activeWorkoutStartedAt === null) startWorkout();
              // The ringing bell opens the workout at the next set; the logger opens it.
              else if (restDoneAt !== null) setRestGoRequest((request) => request + 1);
              else resumeLiveWorkout();
            }}
            startMenu={{
              upNextLabel:
                startMenuUpNext.label &&
                !startMenuUpNext.isRestDay &&
                !startMenuUpNext.needsSplitUpdate
                  ? `${startMenuUpNext.label} day`
                  : null,
              onCardio: () => startWhenHomeConfirmed(() => startCardioRef.current()),
              // A rest day's own type is never started; without a next training day, or with its
              // workout already done, no Up next.
              onUpNext:
                startMenuUpNextDone || (upNext.isRestDay && !startMenuUpNext.recommendation)
                  ? null
                  : () => startUpNext('menu'),
              onEmpty: () => startWorkout(),
            }}
          />
        )}
        {trainSheetOpen && user && (
          <TrainTogetherSheet
            user={user}
            session={trainTogether.session}
            partners={trainTogether.partners}
            palettes={trainPalettes}
            invite={trainTogether.invite}
            inviteSeconds={trainTogether.inviteSeconds}
            creatingInvite={trainTogether.creatingInvite}
            joining={trainTogether.joining}
            leaving={trainTogether.leaving}
            onCreateInvite={trainTogether.createInvite}
            onJoin={async (token) => {
              const joined = await trainTogether.join(token);
              if (!joined || !trainMountedRef.current) return;
              completeTrainJoin(joined, token);
            }}
            onLeave={leaveTrainSession}
            onCancelInvite={trainTogether.cancelInvite}
            onClose={() => setTrainSheetOpen(false)}
          />
        )}
        {trainStartPartnerId &&
          (() => {
            const index = trainTogether.partners.findIndex(
              (partner) => partner.user_id === trainStartPartnerId,
            );
            const partner: TrainMember | null = index >= 0 ? trainTogether.partners[index] : null;
            if (!partner) return null;
            return (
              <TrainTogetherStartSheet
                partner={partner}
                palette={trainPalettes[index]}
                catalogueLoaded={exerciseCatalogue.loaded}
                catalogueError={exerciseCatalogue.error}
                onRetryCatalogue={() => void refreshData({ activityLabel: 'Reloading exercises…' })}
                onStartWithPartner={() => {
                  if (!exerciseCatalogue.loaded) return;
                  setTrainStartPartnerId(null);
                  const date = localDate();
                  if (!partner.workout) {
                    startWorkout(date);
                    return;
                  }
                  const { template, unmatched } = partnerStartTemplate(
                    partner.workout,
                    exercises,
                    date,
                  );
                  startWorkout(
                    date,
                    false,
                    template.exercises.length > 0 ? template : null,
                    template.category,
                  );
                  const notice = unmatchedExercisesNotice(unmatched.length);
                  if (notice) showToast(notice);
                }}
                onStartOwn={() => {
                  setTrainStartPartnerId(null);
                  startWorkout();
                }}
                onClose={() => setTrainStartPartnerId(null)}
              />
            );
          })()}
        {activePartnerId === null && syncQuestion && !syncConflictDismissed && (
          <ActiveWorkoutSyncDialog
            conflict={syncQuestion}
            exercises={exercises}
            workouts={workouts}
            onResolve={workoutSync.resolve}
            onClose={() => setSyncConflictDismissed(true)}
          />
        )}
        {/* Failed syncs retry in the background; only a conflict needs the user. This floats
            over the screen, so it never pushes the workout down. */}
        {activePartnerId === null && syncQuestion && syncConflictDismissed && (
          <button
            type="button"
            className="workout-sync-reopen primary-action"
            onClick={() => setSyncConflictDismissed(false)}
          >
            Resolve workout sync
          </button>
        )}
      </div>
    </AppContentProviders>
  );
}

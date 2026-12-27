import { SexMark } from './SexMark';
import { AppEditionBadge } from './AppEditionBadge';
import { HomeTips } from './HomeTips';
import { api } from './api';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import './liveSession.css';
import { Toast } from './Toast';
import type { UndoBodyweightCheckIn } from './bodyweightCheckIn';
import { ConsistencyStats } from './ConsistencyCard';
import {
  HOME_READS_SHOWN,
  homeReadNotice,
  missingFigures,
  missingRead,
  SCREEN_READS,
  type MissingRead,
} from './homePendingReads';
import { HomeReadProblem, type HomeReadsView } from './HomeReadProblem';
import { PendingValue } from './PendingValue';
import { consistencyWeeks } from './consistencyWeeks';
import { recordKindLabel } from './recordLabels';
import { Icon } from './Icon';
import { ProfileAvatar } from './ProfileAvatar';
import { MuscleSetsCard } from './MuscleSetsCard';
import { withMuscleSetGoal } from './muscleGoalEditing';
import type { MuscleSetsWeek } from './liveMuscleSets';
import { formatMemberSince, formatProfileTotal as formatTotal } from './profileDisplay';
import { HomeLayoutSections } from './HomeLayoutSections';
import type { useHomeLayout } from './useHomeLayout';
import {
  activityCardSettings,
  homeSectionFolds,
  homeSectionSettings,
  updateHomeSectionSettings,
  type HomeSectionId,
} from './homeLayout';
import { CardioGoalCard } from './CardioGoalCard';
import { BodyCheckInSettingsForm } from './BodyCheckInSettings';
import type { BodyCheckInMode } from './homeLayout';
import { CardioGoalCardSettingsForm } from './CardioGoalCardSettings';
import { ActivityCardSettingsForm } from './ActivityCardSettings';
import { SparkBars, Sparkline } from './PulseCharts';
import {
  latestTopSets,
  prSetCount,
  recentRecords,
  shortDate,
  trainingDayGrid,
  weekStartDayFrom,
  weeklyTrainingTotals,
  upNextSetLabel,
  type SessionTemplate,
} from './trainingSummary';
import type {
  BodyMeasurement,
  BodyWeightGoal,
  DashboardData,
  Exercise,
  ExerciseLibrarySummary,
  FriendFeedItem,
  PersonalRecord,
  TrackedWorkout,
  User,
  WeeklyMuscleContribution,
  WorkoutRecommendation,
  WorkoutTypeColors,
} from './types';
import { localDate } from './utils';
import { shownBodyWeightGoals, useShownBodyWeightGoals } from './bodyScreenData';
import { useUserSession } from './userContext';
import { useWeighInQuestion } from './useWeighInQuestion';
import { goalReachedMessage, type WeighIn } from './weighInCheck';
import { useTrainingPreferences, useWeightUnit } from './trainingPreferencesContext';
import { WeekCard } from './WeekCard';
import { WeightInput } from './WeightInput';
import { useDailyCheckIns } from './useDailyCheckIns';
import { ProfileButton } from './AccountHeaderActions';
import { useUpNextSession } from './upNext';
import { NEXT_AFTER_SYNC, upNextDoneLabel, type UpNextDone } from './upNextDone';
import {
  formatWeight,
  recordDisplayValue,
  weightFromKg,
  weightInputValue,
  weightUnitName,
} from './weightUnits';
import { TrainingBlockCardSettingsForm } from './TrainingBlockHomeCard';
import { TrainingBlockHome } from './TrainingBlockSummary';
import { homeBlockCard } from './trainingBlockHome';
import { useTrainingBlocks } from './trainingBlocksContext';
import {
  BodyGoalCard,
  CardioDistanceCard,
  CardioDistanceSettingsForm,
  ExerciseSpotlightCard,
  ExerciseSpotlightSettingsForm,
  FriendsWeekCard,
  MuscleFreshnessCard,
} from './HomeInsightCards';
import { homeDateLine } from './homeDateLine';
import { exerciseNameMap, muscleFreshness, spotlightOptions } from './homeInsights';
import { WholeParts } from './WholeParts';
import {
  BODY_FAT_RANGE_ERROR,
  activityAverageLabel,
  bodyCheckInView,
  bodyFatEntry,
  bodyweightStatCaption,
  bodyweightTrendCaption,
  checkInChange,
  checkInSavedMessage,
  homeActivityStats,
  homeBodyweightStats,
  monthChangeTowardsGoal,
  homeCardioGoals,
  homeCheckInMode,
  nudgedBodyFat,
  nudgedBodyweightKg,
  quickCheckInEntry,
  validBodyFat,
  weekCounts,
} from './homeStats';
import { weekStreakLabel } from './weekStreak';

export function PageHeader({
  eyebrow,
  eyebrowLead,
  eyebrowAction,
  title,
  titleAction,
  actions,
  accountActions,
  onOpenSettings,
  headingLevel = 1,
}: {
  eyebrow?: ReactNode;
  /** Leads the eyebrow line, before the eyebrow text. */
  eyebrowLead?: ReactNode;
  /** Sits beside the eyebrow; the row keeps its height whether or not it renders. */
  eyebrowAction?: ReactNode;
  title: string;
  titleAction?: ReactNode;
  actions?: ReactNode;
  accountActions?: ReactNode;
  onOpenSettings?: () => void;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <header className="page-header">
      <div>
        {eyebrow &&
          (eyebrowAction || eyebrowLead ? (
            <div className="page-eyebrow-row">
              {eyebrowLead}
              <p className="page-eyebrow">{eyebrow}</p>
              {eyebrowAction}
            </div>
          ) : (
            <p className="page-eyebrow">{eyebrow}</p>
          ))}
        {titleAction ? (
          <div className="page-header-title-row">
            <Heading>{title}</Heading>
            {titleAction}
          </div>
        ) : (
          <Heading>{title}</Heading>
        )}
      </div>
      {(actions || accountActions || onOpenSettings) && (
        <div className="page-header-actions">
          {actions}
          {accountActions}
          {onOpenSettings && <SettingsButton onClick={onOpenSettings} />}
        </div>
      )}
    </header>
  );
}

/** A card's figures, while they are on their way or once they could not be loaded. */
function MissingLine({ state, name }: { state: MissingRead; name: string }) {
  return <p className="pulse-empty-line">{missingFigures(state, name)}</p>;
}

/**
 * Recent records while the records are still on their way: three rows the size of real ones.
 * A record set while the account had a body weight shows it on a second line ("at 80.4 kg BW"),
 * so the rows take two lines for anyone who logs body weight and the list does not grow when the
 * records land.
 */
function RecordListPlaceholder({ withBodyweight }: { withBodyweight: boolean }) {
  return (
    <ul className="record-list is-pending">
      {[0, 1, 2].map((row) => (
        <li key={row}>
          <span className="record-placeholder">
            <span className="record-icon" aria-hidden="true">
              <Icon name="trophy" />
            </span>
            <span className="record-copy">
              <b>
                <PendingValue wide />
              </b>
              <small>
                <PendingValue wide />
                {withBodyweight && (
                  <span className="record-bodyweight">
                    <PendingValue />
                  </span>
                )}
              </small>
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** "Start workout", or "Start" on a card a third of the row wide; give the button both words. */
function StartWorkoutLabel() {
  return (
    <span>
      Start<span className="next-session-start-rest"> workout</span>
    </span>
  );
}

export function SettingsButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="icon-button-pulse" type="button" onClick={onClick} aria-label="Settings">
      <Icon name="settings" />
    </button>
  );
}

export interface TodayScreenProps {
  home: ReturnType<typeof useHomeLayout>;
  data: DashboardData | null;
  muscleSets?: { weeklySets?: MuscleSetsWeek; history?: MuscleSetsWeek[] };
  workouts: TrackedWorkout[];
  measurements: BodyMeasurement[];
  personalRecords: PersonalRecord[];
  /** Where Home's reads stand; figures worked out from a missing one are never shown as 0. */
  homeReads?: HomeReadsView;
  categoryColors: WorkoutTypeColors;
  workoutStartedAt: number | null;
  /** The running workout's name, shown where Up next sits while it is minimised. */
  liveWorkoutName?: string | null;
  onResumeWorkout?: () => void;
  workoutSaving?: boolean;
  todayBodyweight: number | null;
  todayBodyFat?: number | null;
  onSaveBodyweight: (weight: number, bodyFat?: number) => Promise<UndoBodyweightCheckIn>;
  onSaveBodyFat?: (bodyFat: number) => Promise<UndoBodyweightCheckIn>;
  onStartTemplate: (template: SessionTemplate) => void;
  onStartEmpty: () => void;
  onStartRecommended?: () => void;
  onEditSplit?: () => void;
  /** Moves the split past Up next's day; only given when that day can be skipped. */
  onSkipSplitDay?: () => void;
  /** Up next moved on to today, when the kept figures are from an earlier day. */
  upNext?: WorkoutRecommendation | null;
  /** Up next's workout is done, though the server's plan does not say so yet. */
  upNextDone?: UpNextDone | null;
  skippingSplitDay?: boolean;
  onOpenHistory: () => void;
  onOpenWorkout?: (contribution: WeeklyMuscleContribution) => void | Promise<void>;
  onOpenProgress: (exerciseId?: string) => void;
  onOpenCardio: () => void;
  onOpenBody: () => void;
  onOpenSettings: () => void;
  /** Omitted when the account cannot upload videos, which hides the video entry point. */
  onOpenVideos?: () => void;
  /** Omitted outside the signed-in app (tests). */
  onOpenProfile?: () => void;
  /** Shown on the profile button so the signed-in account is visible at a glance. */
  profileLabel?: string;
  profilePhotoUrl?: string | null;
  /** The signed-in account for the Profile section; omitted outside the signed-in app. */
  profile?: Pick<
    User,
    'display_name' | 'username' | 'profile_photo_url' | 'profile_border' | 'sex' | 'created_at'
  >;
  /** Friend requests waiting for an answer, shown as a count on the profile button. */
  friendRequests?: number;
  notifications?: ReactNode;
  accountActions?: ReactNode;
  /** Unresolved app feedback, shown to administrators beside friend requests. */
  openFeedback?: number;
  /** The two views of the This week card: the training calendar, and this week's days. */
  calendar?: ReactNode;
  thisWeek?: ReactNode;
  /** The Friends card with friends' latest sessions; omitted outside the signed-in app. */
  friendsActivity?: ReactNode;
  /** Estimated 1RM trends for Exercise spotlight; null while they load. */
  exerciseSummaries?: ExerciseLibrarySummary[] | null;
  exercises?: Exercise[];
  /** Changes whenever saved data changes, so cards with their own data read it again. */
  dataRevision?: string | null;
  /** Whether Home is the screen on show; Friends this week reads only while it is. */
  active?: boolean;
  onOpenFriend?: (friend: FriendFeedItem['friend']) => void;
  onOpenSocial?: () => void;
  onChooseSharing?: () => void;
  today?: string;
}

export function TodayScreen({
  home,
  data,
  muscleSets,
  workouts,
  measurements,
  personalRecords,
  homeReads,
  categoryColors,
  workoutStartedAt,
  liveWorkoutName = null,
  onResumeWorkout,
  workoutSaving = false,
  todayBodyweight,
  todayBodyFat = null,
  onSaveBodyweight,
  onSaveBodyFat,
  onStartTemplate,
  onStartEmpty,
  onStartRecommended,
  onEditSplit,
  onSkipSplitDay,
  upNext,
  upNextDone = null,
  skippingSplitDay = false,
  onOpenHistory,
  onOpenWorkout,
  onOpenProgress,
  onOpenCardio,
  onOpenBody,
  onOpenSettings,
  onOpenVideos,
  onOpenProfile,
  profileLabel,
  profilePhotoUrl,
  profile,
  friendRequests = 0,
  notifications,
  accountActions,
  openFeedback = 0,
  calendar,
  thisWeek,
  friendsActivity,
  exerciseSummaries = null,
  exercises,
  dataRevision = null,
  active = true,
  onOpenFriend,
  onOpenSocial,
  onChooseSharing,
  today = localDate(),
}: TodayScreenProps) {
  const weightUnit = useWeightUnit();
  const trainingPreferences = useTrainingPreferences();
  const musclePreferences = trainingPreferences.preferences;
  const muscleSetGoal = musclePreferences?.weekly_muscle_set_goal ?? 10;
  const muscleGoals = musclePreferences?.weekly_muscle_set_goals;
  /** Saves one muscle's weekly goal from Home; `null` returns it to the default goal. */
  async function saveMuscleGoal(muscle: string, goal: number | null) {
    if (!musclePreferences) throw new Error('Training preferences are still loading. Try again.');
    const saved = await api.updateTrainingPreferences({
      ...musclePreferences,
      weekly_muscle_set_goals: withMuscleSetGoal(
        musclePreferences.weekly_muscle_set_goals,
        muscle,
        goal,
      ),
    });
    trainingPreferences.applySaved(saved);
    window.dispatchEvent(new Event('training-preferences-updated'));
  }
  const weekStartDay = weekStartDayFrom(data?.weekly_sets?.week_start ?? data?.zone2?.week_start);
  const trainingBlocks = useTrainingBlocks();
  const blockCard = useMemo(
    () =>
      homeBlockCard({
        blocks: trainingBlocks.config.blocks,
        loading: trainingBlocks.loading,
        error: !!trainingBlocks.error,
        workouts,
        today,
        weekStartDay,
      }),
    [
      trainingBlocks.config.blocks,
      trainingBlocks.loading,
      trainingBlocks.error,
      workouts,
      today,
      weekStartDay,
    ],
  );
  const layout = home.editing ? home.draft : home.layout;
  const workoutWeeks = activityCardSettings(layout, 'workouts').weeks;
  const cardioWeeks = activityCardSettings(layout, 'cardio_sessions').weeks;
  const cardioDates = data?.cardio_dates_without_workout;
  const weeks = useMemo(
    () => weeklyTrainingTotals(workouts, today, weekStartDay, 12, cardioDates),
    [cardioDates, today, weekStartDay, workouts],
  );
  const grid = useMemo(
    () => trainingDayGrid(workouts, today, weekStartDay, 12),
    [today, weekStartDay, workouts],
  );
  const {
    recommendation,
    label: recommendationLabel,
    template,
    type: recommendedType,
    isRestDay,
    needsSplitUpdate,
  } = useUpNextSession(upNext ?? data?.recommendation, workouts, today);
  const latestSets = useMemo(() => latestTopSets(workouts, today), [workouts, today]);
  const reads = homeReads?.reads ?? HOME_READS_SHOWN;
  const dashboardMissing = missingRead(reads, 'dashboard');
  const workoutsMissing = missingRead(reads, 'workouts');
  const {
    workoutsThisWeek,
    cardioSessionsThisWeek,
    workoutHistory,
    cardioHistory,
    averageWorkouts,
    averageCardioSessions,
  } = homeActivityStats({
    weeks,
    // An empty list counts as loaded only where the reads say so.
    haveWorkouts: workouts.length > 0 || (!!homeReads && !workoutsMissing),
    data,
    workoutWeeks,
    cardioWeeks,
  });
  const trainingDays = grid.flat().filter((day) => day.workouts > 0).length;
  const { goals: cardioGoals, daysLeft: cardioDaysLeft } = homeCardioGoals(data, today);
  const bodyweightStats = useMemo(
    () => homeBodyweightStats(measurements, today, weekStartDay),
    [measurements, today, weekStartDay],
  );
  const {
    latest,
    priorBodyweight,
    priorBodyFat,
    latestBodyFat,
    recentWeights,
    monthChange,
    weeklyWeights,
  } = bodyweightStats;
  const checkInMode = homeCheckInMode(
    homeSectionSettings(layout, 'check_in').mode,
    latestBodyFat !== null,
  );
  // What the cards on Home also say for the ones it hides.
  const folds = homeSectionFolds(layout);
  const records = recentRecords(personalRecords, 3);
  const exerciseNames = useMemo(() => exerciseNameMap(workouts, exercises), [workouts, exercises]);
  const spotlightChoices = useMemo(
    () => spotlightOptions(exerciseSummaries ?? [], exerciseNames),
    [exerciseSummaries, exerciseNames],
  );
  const thisWeekSets = muscleSets?.weeklySets ?? data?.weekly_sets;
  const earlierWeekSets = muscleSets?.history ?? data?.weekly_sets_history;
  const freshMuscles = useMemo(
    () => muscleFreshness([thisWeekSets, ...(earlierWeekSets ?? [])], today),
    [thisWeekSets, earlierWeekSets, today],
  );
  const strengthRecordCount = useMemo(() => prSetCount(personalRecords), [personalRecords]);
  // Cardio is counted from the workouts and, for sessions saved without one, the dashboard.
  const cardioMissing = workoutsMissing ?? dashboardMissing;
  const recordsMissing = missingRead(reads, 'records');
  const checkInsMissing = missingRead(reads, 'checkIns');
  /** Known from the dashboard alone, so a new account need not wait for its (empty) lists. */
  const neverTrained = data?.history?.total_workouts === 0;
  /** Whether there is an earlier session of the suggested type shows once the workouts are here. */
  const lastSessionUnknown = Boolean(recommendation && workoutsMissing && !neverTrained);
  // Without the dashboard, whether there is a split is unknown, so neither is claimed.
  const splitLabel = recommendation?.split_name
    ? 'Edit split'
    : dashboardMissing
      ? 'Split'
      : 'Set up split';
  const memberSince = profile ? formatMemberSince(profile.created_at, 'short') : null;

  const checkIns = useDailyCheckIns(onSaveBodyweight, onSaveBodyFat);
  const sections: Record<HomeSectionId, ReactNode> = {
    profile: profile ? (
      <section className="pulse-card today-profile" aria-labelledby="today-profile-title">
        {onOpenProfile ? (
          <button
            className="today-profile-photo"
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
          >
            <ProfileAvatar
              className="profile-avatar today-profile-avatar"
              user={profile}
              animated
            />
          </button>
        ) : (
          <ProfileAvatar className="profile-avatar today-profile-avatar" user={profile} animated />
        )}
        <div className="today-profile-body">
          <h2 id="today-profile-title">
            {profile.display_name.trim() || profile.username}
            <SexMark sex={profile.sex} />
          </h2>
          <p>
            <WholeParts
              text={`@${profile.username}${memberSince ? ` · since ${memberSince}` : ''}`}
            />
          </p>
          <dl className="today-profile-stats">
            <div>
              <dt>
                <span className="today-profile-icon workouts" aria-hidden="true">
                  <Icon name="calendar" />
                </span>
                Workouts
              </dt>
              <dd className="num">
                {formatTotal(data?.history?.strength_workouts ?? data?.history?.total_workouts)}
              </dd>
            </div>
            <div>
              <dt>
                <span className="today-profile-icon cardio" aria-hidden="true">
                  <Icon name="heart" />
                </span>
                Cardio
              </dt>
              <dd className="num">{formatTotal(data?.total_cardio_sessions)}</dd>
            </div>
            <div>
              <dt>
                <span className="today-profile-icon records" aria-hidden="true">
                  <Icon name="trophy" />
                </span>
                PRs
              </dt>
              <dd className="num">
                {recordsMissing ? (
                  <PendingValue failed={recordsMissing === 'failed'} />
                ) : (
                  formatTotal(data ? strengthRecordCount : null)
                )}
              </dd>
            </div>
          </dl>
        </div>
      </section>
    ) : null,
    'next-workout':
      workoutStartedAt === null ? (
        <section className="pulse-card next-session" aria-labelledby="next-session-title">
          <div className="next-session-top">
            <p className="next-session-tag">
              {upNextDone && <Icon name="check" />}
              {recommendation && !upNextDone && !isRestDay && !needsSplitUpdate && (
                <i
                  className="category-dot"
                  style={{
                    background: recommendedType?.color ?? categoryColors[recommendation.category],
                  }}
                  aria-hidden="true"
                />
              )}
              {upNextDone
                ? upNextDoneLabel(upNextDone, today)
                : recommendation
                  ? 'Up next'
                  : 'Ready when you are'}
            </p>
            {(onSkipSplitDay || onEditSplit) && (
              <div className="next-session-links">
                {onSkipSplitDay && (
                  <button
                    className="pulse-button link small next-session-skip"
                    type="button"
                    onClick={onSkipSplitDay}
                    disabled={skippingSplitDay}
                    aria-label={`Skip ${recommendationLabel?.toLowerCase() ?? 'this'} day`}
                  >
                    <Icon name="skip" />
                    Skip
                  </button>
                )}
                {onEditSplit && (
                  <button className="pulse-button link small" type="button" onClick={onEditSplit}>
                    {splitLabel}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="next-session-head">
            <h2 id="next-session-title">
              {needsSplitUpdate
                ? 'Update your split'
                : recommendationLabel
                  ? `${recommendationLabel} day`
                  : 'Start a workout'}
            </h2>
            {upNextDone ? null : recommendation?.scheduled_date &&
              recommendation.scheduled_date > today ? (
              <small>{shortDate(recommendation.scheduled_date)}</small>
            ) : (
              template && (
                <small>
                  {recommendation?.routine_day?.movements.length
                    ? 'Routine'
                    : template.planned === 'type'
                      ? 'Saved'
                      : `Last: ${shortDate(template.sourceWorkout.workout_date)}`}
                </small>
              )
            )}
          </div>
          {upNextDone ? (
            upNextDone.nextAfterSync && <p className="next-session-meta">{NEXT_AFTER_SYNC}</p>
          ) : template ? (
            <>
              <ul className="next-session-exercises">
                {template.exercises.slice(0, 6).map((item) => {
                  const label = upNextSetLabel(item, latestSets.get(item.exercise.id), weightUnit);
                  return (
                    <li key={item.exercise.id}>
                      <span title={item.exercise.name}>{item.exercise.name}</span>
                      <b className="num" title={label.title}>
                        {label.text}
                      </b>
                    </li>
                  );
                })}
              </ul>
              {template.exercises.length > 6 && (
                <p className="next-session-more">
                  +{template.exercises.length - 6} more
                  {template.planned ? '' : ' from last time'}
                </p>
              )}
            </>
          ) : needsSplitUpdate ? (
            <p className="inline-error">{recommendation?.reason}</p>
          ) : !isRestDay &&
            !recommendation?.split_name &&
            !dashboardMissing &&
            !(lastSessionUnknown && workoutsMissing === 'failed') ? (
            // While the workouts are on their way it only holds its place, so the page stays put.
            <p
              className={`next-session-meta${lastSessionUnknown ? ' is-pending' : ''}`}
              aria-hidden={lastSessionUnknown || undefined}
            >
              {recommendation
                ? 'No previous session of this type yet. Start empty and add exercises.'
                : 'Log your first session to get a suggested next workout.'}
            </p>
          ) : null}
          <div className="next-session-actions">
            {upNextDone ? (
              <button
                className="pulse-button next-session-another"
                type="button"
                onClick={onStartEmpty}
                disabled={workoutSaving}
              >
                <Icon name="plus" />
                Start another workout
              </button>
            ) : template ? (
              <button
                className="pulse-button primary"
                type="button"
                onClick={() =>
                  onStartRecommended ? onStartRecommended() : onStartTemplate(template)
                }
                aria-label={`Start ${recommendationLabel?.toLowerCase()} workout`}
                disabled={workoutSaving}
              >
                <Icon name="play" filled />
                <StartWorkoutLabel />
              </button>
            ) : (
              <button
                className="pulse-button primary"
                type="button"
                onClick={
                  isRestDay || needsSplitUpdate
                    ? onStartEmpty
                    : (onStartRecommended ?? onStartEmpty)
                }
                aria-label="Start workout"
                disabled={workoutSaving}
              >
                <Icon name="plus" />
                <StartWorkoutLabel />
              </button>
            )}
            {/* On a rest day, or while the split needs updating, Start workout already starts
                empty, so a second Empty button would do the same thing. */}
            {!upNextDone && (template || !(isRestDay || needsSplitUpdate)) && (
              <button
                className="pulse-button primary next-session-empty"
                type="button"
                onClick={onStartEmpty}
                aria-label="Start empty workout"
                disabled={workoutSaving}
              >
                Empty
              </button>
            )}
          </div>
        </section>
      ) : onResumeWorkout ? (
        <section
          className="pulse-card next-session live-session"
          aria-labelledby="live-session-title"
        >
          {/* Edit split stays where Up next had it, so the split can change mid-workout. */}
          <div className="next-session-top">
            <p className="next-session-tag live-session-tag">
              <i aria-hidden="true" />
              In progress
            </p>
            {onEditSplit && (
              <div className="next-session-links">
                <button className="pulse-button link small" type="button" onClick={onEditSplit}>
                  {splitLabel}
                </button>
              </div>
            )}
          </div>
          <div className="live-session-row">
            <h2 id="live-session-title">{liveWorkoutName?.trim() || 'Workout'}</h2>
            <button className="pulse-button primary" type="button" onClick={onResumeWorkout}>
              <Icon name="play" filled />
              Resume
            </button>
          </div>
        </section>
      ) : null,
    // Before the first block, the card offers to start one once there are a few weeks of training
    // to build on; people who don't want it hide it.
    'training-block': blockCard ? (
      <TrainingBlockHome
        block={blockCard.kind === 'block' ? blockCard.block : null}
        config={trainingBlocks.config}
        today={today}
        style={homeSectionSettings(home.editing ? home.draft : home.layout, 'training_block').style}
        onOpen={() => {
          trainingBlocks.select('current');
          onOpenProgress();
        }}
      />
    ) : null,
    workouts: (
      <button type="button" className="pulse-kpi" onClick={onOpenHistory}>
        <span>Workouts</span>
        <strong>{workoutsThisWeek ?? '–'}</strong>
        <em>
          {workoutsMissing ? (
            <>
              {workoutWeeks}-wk avg <PendingValue failed={workoutsMissing === 'failed'} />
            </>
          ) : (
            activityAverageLabel(averageWorkouts, workoutWeeks)
          )}
        </em>
        <SparkBars
          values={workoutsMissing ? [] : workoutHistory}
          label={`Workouts per week, last ${workoutWeeks} weeks`}
        />
      </button>
    ),
    'cardio-sessions': (
      <button type="button" className="pulse-kpi" onClick={onOpenCardio} data-guide-target="cardio">
        <span>Cardio sessions</span>
        <strong>
          {cardioMissing ? (
            <PendingValue failed={cardioMissing === 'failed'} />
          ) : (
            (cardioSessionsThisWeek ?? '–')
          )}
        </strong>
        <em>
          {cardioMissing ? (
            <>
              {cardioWeeks}-wk avg <PendingValue failed={cardioMissing === 'failed'} />
            </>
          ) : (
            activityAverageLabel(averageCardioSessions, cardioWeeks)
          )}
        </em>
        <SparkBars
          values={cardioMissing ? [] : cardioHistory}
          label={`Cardio sessions per week, last ${cardioWeeks} weeks`}
        />
      </button>
    ),
    'weekly-bodyweight': (
      <button type="button" className="pulse-kpi" onClick={onOpenBody}>
        <span>Body weight</span>
        <strong>
          {checkInsMissing ? (
            <PendingValue wide failed={checkInsMissing === 'failed'} />
          ) : latest ? (
            `${weightFromKg(latest.weight_kg, weightUnit).toFixed(1)} ${weightUnit}`
          ) : (
            '–'
          )}
        </strong>
        <em>
          {checkInsMissing === 'failed' ? (
            'Not loaded'
          ) : checkInsMissing ? (
            <PendingValue wide />
          ) : (
            bodyweightStatCaption(monthChange, measurements.length, weightUnit)
          )}
        </em>
        <Sparkline
          values={weeklyWeights}
          label="Average body weight per week, last 12 weeks"
          height={26}
        />
      </button>
    ),
    'this-week': thisWeek ? (
      <WeekCard
        counts={weekCounts(folds, {
          workouts: workoutsMissing ? null : workoutsThisWeek,
          cardio: cardioMissing ? null : cardioSessionsThisWeek,
        })}
        streak={weekStreakLabel(data?.week_streak)}
        week={dashboardMissing ? <MissingLine state={dashboardMissing} name="week" /> : thisWeek}
        calendar={
          dashboardMissing ? (
            <MissingLine state={dashboardMissing} name="calendar" />
          ) : (
            <>
              <ConsistencyStats
                streak={data?.week_streak}
                own
                trainingDays={workoutsMissing ? null : trainingDays}
                failed={workoutsMissing === 'failed'}
                weeks={consistencyWeeks(data?.history?.first_workout_date, today)}
              />
              {calendar}
            </>
          )
        }
      />
    ) : null,
    'muscle-sets': (
      <MuscleSetsCard
        weeklySets={muscleSets?.weeklySets ?? data?.weekly_sets}
        history={muscleSets?.history ?? data?.weekly_sets_history}
        missing={dashboardMissing}
        goal={muscleSetGoal}
        goals={muscleGoals}
        onOpenWorkout={onOpenWorkout}
        onChangeGoal={musclePreferences ? saveMuscleGoal : undefined}
      />
    ),
    zone2: (
      <CardioGoalCard
        goals={cardioGoals}
        settings={homeSectionSettings(home.editing ? home.draft : home.layout, 'zone2')}
        daysLeft={cardioDaysLeft}
        missing={dashboardMissing}
        onOpen={onOpenCardio}
      />
    ),
    'bodyweight-trend': (
      <button type="button" className="pulse-card pulse-mini" onClick={onOpenBody}>
        <span>Bodyweight</span>
        <strong>
          {checkInsMissing ? (
            <PendingValue failed={checkInsMissing === 'failed'} />
          ) : latest ? (
            weightFromKg(latest.weight_kg, weightUnit).toFixed(1)
          ) : (
            '–'
          )}
          <small> {weightUnit}</small>
        </strong>
        <Sparkline
          values={recentWeights.map((weight) => weightFromKg(weight, weightUnit))}
          label={`Bodyweight in ${weightUnitName(weightUnit)}, last 30 check-ins`}
          height={70}
          yAxis
        />
        <p>
          {checkInsMissing === 'failed' ? (
            missingFigures(checkInsMissing, 'check-ins')
          ) : checkInsMissing ? (
            <PendingValue wide />
          ) : (
            <BodyweightTrendCaption
              stats={bodyweightStats}
              measurements={measurements}
              revision={dataRevision}
            />
          )}
        </p>
      </button>
    ),
    'combined-check-in': (
      <DashboardQuickBodyweight
        mode={checkInMode}
        trend={
          folds.bodyweightTrend && recentWeights.length > 1
            ? {
                weights: recentWeights,
                caption: (
                  <BodyweightTrendCaption
                    stats={bodyweightStats}
                    measurements={measurements}
                    revision={dataRevision}
                  />
                ),
                onOpen: onOpenBody,
              }
            : undefined
        }
        latestBodyweight={latest?.weight_kg ?? null}
        measurements={measurements}
        weightGoals={() => shownBodyWeightGoals(dataRevision) ?? []}
        todayBodyweight={todayBodyweight}
        todayBodyFat={todayBodyFat}
        priorBodyweight={priorBodyweight}
        priorBodyFat={priorBodyFat}
        latestBodyFat={latestBodyFat}
        missing={checkInsMissing}
        {...checkIns}
      />
    ),
    records: (
      <section className="pulse-card" aria-labelledby="records-title">
        <header className="pulse-card-header">
          <h2 id="records-title">Recent records</h2>
          <button
            type="button"
            className="pulse-button link small"
            onClick={() => onOpenProgress()}
          >
            Progress
          </button>
        </header>
        {recordsMissing === 'failed' ? (
          <MissingLine state={recordsMissing} name="records" />
        ) : recordsMissing ? (
          <RecordListPlaceholder withBodyweight={!!checkInsMissing || measurements.length > 0} />
        ) : records.length ? (
          <ul className="record-list">
            {records.map((record) => (
              <li key={record.id}>
                <button type="button" onClick={() => onOpenProgress(record.exercise_id)}>
                  <span className="record-icon" aria-hidden="true">
                    <Icon name="trophy" />
                  </span>
                  <span className="record-copy">
                    <b>{record.exercise_name ?? 'Exercise'}</b>
                    <small>
                      <WholeParts
                        text={`${recordKindLabel(record, weightUnit)} · ${shortDate(record.achieved_date)}`}
                      />
                      {record.bodyweight_kg != null && (
                        <span className="record-bodyweight">
                          at {formatWeight(record.bodyweight_kg, weightUnit)} BW
                        </span>
                      )}
                    </small>
                  </span>
                  <strong className="num">{recordDisplayValue(record, weightUnit)}</strong>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="pulse-empty-line">Your next strength milestone will appear here.</p>
        )}
      </section>
    ),
    friends: friendsActivity ?? null,
    'body-goal': (
      <BodyGoalCard
        measurements={measurements}
        missing={checkInsMissing}
        today={today}
        weightUnit={weightUnit}
        revision={dataRevision}
        onOpenBody={onOpenBody}
      />
    ),
    'exercise-spotlight': (
      <ExerciseSpotlightCard
        summaries={exerciseSummaries}
        names={exerciseNames}
        settings={homeSectionSettings(layout, 'exercise_spotlight')}
        weightUnit={weightUnit}
        onOpenProgress={onOpenProgress}
      />
    ),
    'muscle-freshness': <MuscleFreshnessCard muscles={freshMuscles} missing={dashboardMissing} />,
    'cardio-distance': (
      <CardioDistanceCard
        settings={homeSectionSettings(layout, 'cardio_distance')}
        today={today}
        weekStartDay={weekStartDay}
        revision={dataRevision}
        workouts={workouts}
        onOpenCardio={onOpenCardio}
      />
    ),
    'friends-week': profile ? (
      <FriendsWeekCard
        active={active}
        you={profile}
        workouts={workouts}
        missing={workoutsMissing}
        today={today}
        weekStartDay={weekStartDay}
        revision={dataRevision}
        onOpenFriend={onOpenFriend}
        onOpenSocial={onOpenSocial}
        onChooseSharing={onChooseSharing}
      />
    ) : null,
  };

  return (
    <section className="today-screen content-page">
      <PageHeader
        eyebrow={
          <>
            <span className="home-date-long">{homeDateLine(today)}</span>
            <span className="home-date-short">{shortDate(today)}</span>
          </>
        }
        eyebrowLead={<AppEditionBadge />}
        eyebrowAction={
          <HomeTips
            workouts={workouts}
            createdAt={profile?.created_at}
            hasSplit={!!data?.recommendation?.split_name}
            latestWeightKg={measurements[0]?.weight_kg ?? null}
          />
        }
        title="Home"
        accountActions={
          // Only the pencil works while the layout is being edited, so nothing leaves Home mid-edit.
          <span className="home-header-locks" inert={home.editing}>
            {onOpenVideos && (
              <button
                className="icon-button-pulse"
                type="button"
                onClick={onOpenVideos}
                aria-label="Video logger"
                data-guide-target="videos"
              >
                <Icon name="video" />
              </button>
            )}
            {accountActions ?? (
              <div className="account-header-actions">
                {notifications}
                {onOpenProfile && (
                  <ProfileButton
                    onClick={onOpenProfile}
                    name={profileLabel}
                    photoUrl={profilePhotoUrl}
                    border={profile?.profile_border}
                    friendRequests={friendRequests}
                    openFeedback={openFeedback}
                  />
                )}
              </div>
            )}
            {onOpenSettings && <SettingsButton onClick={onOpenSettings} />}
          </span>
        }
        actions={
          <button
            ref={home.editButton}
            className="icon-button-pulse"
            type="button"
            aria-label={home.editing ? 'Save Home layout' : 'Edit Home layout'}
            title={home.editing ? 'Save Home layout' : 'Edit Home layout'}
            aria-busy={home.saving}
            aria-pressed={home.editing}
            disabled={!home.loaded || (home.editing && (home.saving || home.dragging))}
            onClick={home.toggleEditing}
          >
            <Icon name="edit" />
          </button>
        }
      />

      {homeReads && <HomeReadProblem view={homeReads} names={SCREEN_READS.dashboard} />}
      {/* Try again on that card asks for the layout too. */}
      {home.loadError &&
        !(homeReads && homeReadNotice(reads, SCREEN_READS.dashboard, homeReads.wait)) && (
          <p className="inline-error" role="alert">
            Could not load your saved layout.{' '}
            <button type="button" className="pulse-button link small" onClick={home.retry}>
              Retry
            </button>
          </p>
        )}
      <p className="sr-only" role="status">
        {home.message}
      </p>
      <HomeLayoutSections
        layout={home.editing ? home.draft : home.layout}
        sections={sections}
        onStartEditing={home.loaded && !home.saving ? home.edit : undefined}
        customisers={{
          'combined-check-in': (
            <BodyCheckInSettingsForm
              value={{ mode: checkInMode }}
              onChange={(change) =>
                home.change(updateHomeSectionSettings(home.draft, 'check_in', change))
              }
            />
          ),
          workouts: (
            <ActivityCardSettingsForm
              values={weeks.map((week) => week.workouts)}
              value={activityCardSettings(home.draft, 'workouts')}
              onChange={(change) =>
                home.change(updateHomeSectionSettings(home.draft, 'workouts', change))
              }
            />
          ),
          'cardio-sessions': (
            <ActivityCardSettingsForm
              values={weeks.map((week) => week.cardioSessions)}
              value={activityCardSettings(home.draft, 'cardio_sessions')}
              onChange={(change) =>
                home.change(updateHomeSectionSettings(home.draft, 'cardio_sessions', change))
              }
            />
          ),
          'training-block': (
            <TrainingBlockCardSettingsForm
              value={homeSectionSettings(home.draft, 'training_block')}
              onChange={(change) =>
                home.change(updateHomeSectionSettings(home.draft, 'training_block', change))
              }
            />
          ),
          'exercise-spotlight': (
            <ExerciseSpotlightSettingsForm
              options={spotlightChoices}
              value={homeSectionSettings(home.draft, 'exercise_spotlight')}
              onChange={(change) =>
                home.change(updateHomeSectionSettings(home.draft, 'exercise_spotlight', change))
              }
            />
          ),
          'cardio-distance': (
            <CardioDistanceSettingsForm
              value={homeSectionSettings(home.draft, 'cardio_distance')}
              onChange={(change) =>
                home.change(updateHomeSectionSettings(home.draft, 'cardio_distance', change))
              }
            />
          ),
          zone2: (
            <CardioGoalCardSettingsForm
              goals={cardioGoals.map((goal) => ({ zone: goal.zone, minutes: goal.goal_minutes }))}
              value={homeSectionSettings(home.draft, 'zone2')}
              onChange={(change) =>
                home.change(updateHomeSectionSettings(home.draft, 'zone2', change))
              }
            />
          ),
        }}
        edit={
          home.editing
            ? {
                onChange: home.change,
                onDraggingChange: home.setDragging,
                saving: home.saving,
              }
            : undefined
        }
      />
    </section>
  );
}

function CheckInStatus({
  prior,
  today,
  missing,
  unit,
}: {
  prior: number | null;
  today: number | null;
  /** Set while the check-ins are still on their way, or could not be loaded. */
  missing: MissingRead | null;
  unit: string;
}) {
  const format = (value: number) => `${value.toFixed(1)}${unit === '%' ? '%' : ` ${unit}`}`;
  const change = checkInChange(prior, today);
  const unknown = missing !== null && prior === null && today === null;
  return (
    <span
      className="quick-check-in-status"
      role="status"
      aria-label={
        unknown
          ? missingFigures(missing, 'last check-in')
          : [
              ...(prior === null ? [] : [`Prior: ${format(prior)}`]),
              today === null ? 'Not logged today' : `Saved today: ${format(today)}`,
            ].join('; ')
      }
    >
      {unknown ? (
        <span>
          Last <PendingValue failed={missing === 'failed'} />
        </span>
      ) : today === null ? (
        <span>{prior === null ? 'Not logged today' : `Last ${format(prior)}`}</span>
      ) : (
        <>
          {change !== null && (
            <span className="quick-check-in-change" aria-hidden="true">
              {change === 0 ? (
                '±0.0'
              ) : (
                <>
                  <Icon name={change < 0 ? 'down' : 'up'} />
                  {Math.abs(change).toFixed(1)}
                </>
              )}
            </span>
          )}
          <span className="quick-check-in-today">
            <Icon name="check" />
            {format(today)}
          </span>
        </>
      )}
    </span>
  );
}

/** The recent trend on the check-in, for a Home without the body weight cards; opens Body. */
interface CheckInTrend {
  /** The last 30 check-ins' weights in kg, oldest first. */
  weights: number[];
  caption: ReactNode;
  onOpen: () => void;
}

/** "+1.2 kg in 30 days": green when it went towards the weight goal, whichever way that is. */
function BodyweightTrendCaption({
  stats,
  measurements,
  revision,
}: {
  stats: ReturnType<typeof homeBodyweightStats>;
  measurements: BodyMeasurement[];
  revision: string | null;
}) {
  const weightUnit = useWeightUnit();
  const goals = useShownBodyWeightGoals(revision);
  const { user } = useUserSession();
  return (
    <span
      className={
        monthChangeTowardsGoal(stats, goals ?? [], measurements, user?.sex)
          ? 'trend-towards-goal'
          : undefined
      }
    >
      {bodyweightTrendCaption(stats.monthChange, measurements.length, weightUnit)}
    </span>
  );
}

export function DashboardQuickBodyweight({
  mode: configuredMode = 'combined',
  trend,
  busy = false,
  undoVersion = 0,
  undoVersionRef,
  measurements = [],
  weightGoals,
  latestBodyweight,
  priorBodyweight = null,
  priorBodyFat = null,
  todayBodyweight,
  latestBodyFat = null,
  todayBodyFat = null,
  missing = null,
  onSave,
  onSaveBodyFat,
}: {
  mode?: BodyCheckInMode;
  trend?: CheckInTrend;
  busy?: boolean;
  undoVersion?: number;
  undoVersionRef?: { current: number };
  /** Every check-in, to notice a typing slip and the one that reaches the weight goal. */
  measurements?: BodyMeasurement[];
  /** Read when a weight is saved, so Home never waits for the goals. */
  weightGoals?: () => BodyWeightGoal[];
  latestBodyweight: number | null;
  priorBodyweight?: number | null;
  priorBodyFat?: number | null;
  todayBodyweight: number | null;
  latestBodyFat?: number | null;
  todayBodyFat?: number | null;
  /** Set while the check-ins are still on their way, or could not be loaded. */
  missing?: MissingRead | null;
  onSave: (weight: number, bodyFat?: number) => Promise<UndoBodyweightCheckIn>;
  onSaveBodyFat?: (bodyFat: number) => Promise<UndoBodyweightCheckIn>;
}) {
  const weightUnit = useWeightUnit();
  const initialWeight = todayBodyweight ?? latestBodyweight;
  const { user } = useUserSession();
  const weightField = useRef<HTMLInputElement>(null);
  const weighInQuestion = useWeighInQuestion(measurements);
  const titleId = useId();
  const weightFormId = useId();
  const fatFormId = useId();
  const [weight, setWeight] = useState<number | null>(initialWeight);
  const [bodyFat, setBodyFat] = useState<string>(() => String(todayBodyFat ?? latestBodyFat ?? ''));
  // Entered here since the last save: a late server answer fills only a field nobody has touched.
  const weightEntered = useRef(false);
  const bodyFatEntered = useRef(false);
  const [saving, setSaving] = useState(false);
  const [undo, setUndo] = useState<{
    run: UndoBodyweightCheckIn;
    attempt: number;
    kind: 'weight' | 'fat' | 'combined';
    /** What to say instead when this check-in reaches the weight goal. */
    goalReached: string | null;
    version: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const selectedWeight = weight;
  const { mode, singleButton, combined, headerSave, fatOnly, hasToday, saveKind } = bodyCheckInView(
    {
      mode: configuredMode,
      todayBodyweight,
      todayBodyFat,
      canSaveBodyFat: !!onSaveBodyFat,
    },
  );
  const saveLabel = saving ? `Saving ${saveKind}` : `${hasToday ? 'Update' : 'Log'} ${saveKind}`;

  useEffect(() => {
    if (!bodyFatEntered.current) setBodyFat(String(todayBodyFat ?? latestBodyFat ?? ''));
  }, [todayBodyFat, latestBodyFat]);

  useEffect(() => {
    if (!weightEntered.current) setWeight(todayBodyweight ?? latestBodyweight);
  }, [latestBodyweight, todayBodyweight]);

  function submitWeight() {
    if (saving || busy) return;
    const fatValue = bodyFatEntry(bodyFat);
    const entry = quickCheckInEntry({
      weightKg: selectedWeight,
      bodyFat: fatValue,
      requireBodyFat: singleButton,
      unit: weightUnit,
    });
    setError(entry.error);
    if (entry.error !== null) return;
    const weighIn = { measurement_date: localDate(), weight_kg: entry.weightKg };
    weighInQuestion.askThenSave(weighIn, weightField, () => void save(weighIn, fatValue));
  }

  async function save(weighIn: WeighIn, fatValue: number) {
    const goalReached = goalReachedMessage(
      weightGoals?.() ?? [],
      weighIn,
      measurements,
      user?.sex,
      weightUnit,
    );
    setSaving(true);
    setUndo(null);
    try {
      const run = singleButton
        ? await onSave(weighIn.weight_kg, fatValue)
        : await onSave(weighIn.weight_kg);
      weightEntered.current = false;
      if (singleButton) bodyFatEntered.current = false;
      setUndo({
        run,
        attempt: 0,
        kind: singleButton ? 'combined' : 'weight',
        goalReached,
        version: undoVersionRef?.current ?? 0,
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save today’s weight.');
    } finally {
      setSaving(false);
    }
  }

  async function saveFat() {
    if (saving || busy || !onSaveBodyFat) return;
    const value = bodyFatEntry(bodyFat);
    if (!validBodyFat(value)) {
      setError(BODY_FAT_RANGE_ERROR);
      return;
    }
    if (todayBodyweight === null) {
      setError('Log today’s body weight before logging body fat.');
      return;
    }
    setSaving(true);
    setError(null);
    setUndo(null);
    try {
      const run = await onSaveBodyFat(value);
      bodyFatEntered.current = false;
      setUndo({
        run,
        attempt: 0,
        kind: 'fat',
        goalReached: null,
        version: undoVersionRef?.current ?? 0,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save today’s body fat.');
    } finally {
      setSaving(false);
    }
  }

  function nudgeFat(delta: number) {
    bodyFatEntered.current = true;
    setBodyFat(nudgedBodyFat(bodyFat, latestBodyFat, delta));
    setError(null);
  }

  async function undoSave() {
    if (!undo || saving) return;
    setSaving(true);
    setError(null);
    try {
      await undo.run();
      setUndo(null);
    } catch (undoError) {
      setError(undoError instanceof Error ? undoError.message : 'Could not undo the check-in.');
      setUndo((current) => current && { ...current, attempt: current.attempt + 1 });
    } finally {
      setSaving(false);
    }
  }

  function nudge(delta: number) {
    weightEntered.current = true;
    setWeight(nudgedBodyweightKg(selectedWeight, latestBodyweight, delta, weightUnit));
    setError(null);
  }

  return (
    <section
      className={`pulse-card quick-bodyweight${headerSave ? ' is-paired' : ''}`}
      aria-labelledby={titleId}
    >
      <header className="pulse-card-header">
        <h2 id={titleId} title="Body check-in">
          {trend ? 'Body weight' : 'Check-in'}
        </h2>
        {headerSave && (
          <button
            form={fatOnly ? fatFormId : weightFormId}
            className="pulse-button primary quick-check-in-save"
            aria-label={saveLabel}
            title={saveLabel}
            aria-busy={saving}
            type="submit"
            disabled={saving || busy || (fatOnly && todayBodyweight === null)}
          >
            <Icon name="check" />
            <span className="quick-check-in-save-label" aria-hidden="true">
              {hasToday ? 'Update' : 'Log'}
            </span>
          </button>
        )}
      </header>
      {trend && (
        <button type="button" className="quick-check-in-trend" onClick={trend.onOpen}>
          <Sparkline
            values={trend.weights.map((kg) => weightFromKg(kg, weightUnit))}
            label={`Bodyweight in ${weightUnitName(weightUnit)}, last 30 check-ins`}
            height={36}
          />
          {trend.caption}
          <Icon name="chevron-right" />
        </button>
      )}
      {(mode !== 'fat' || !onSaveBodyFat) && (
        <form
          id={weightFormId}
          onSubmit={(event) => {
            event.preventDefault();
            submitWeight();
          }}
        />
      )}
      {onSaveBodyFat && mode !== 'weight' && !singleButton && (
        <form
          id={fatFormId}
          onSubmit={(event) => {
            event.preventDefault();
            void saveFat();
          }}
        />
      )}
      {(mode !== 'fat' || !onSaveBodyFat) && (
        <section className="quick-check-in-row" aria-label="Body weight check-in">
          <header className="quick-check-in-heading">
            {(combined || headerSave) && <h3>{trend && !combined ? 'Today' : 'Weight'}</h3>}
            <CheckInStatus
              prior={priorBodyweight === null ? null : weightFromKg(priorBodyweight, weightUnit)}
              today={todayBodyweight === null ? null : weightFromKg(todayBodyweight, weightUnit)}
              missing={missing}
              unit={weightUnit}
            />
          </header>
          <div className={`quick-bodyweight-form${singleButton ? ' is-shared' : ''}`}>
            <button
              type="button"
              className="stepper"
              onClick={() => nudge(-0.1)}
              aria-label={`Decrease by 0.1 ${weightUnit}`}
              disabled={saving || busy}
            >
              −
            </button>
            <label>
              <span className="sr-only">Bodyweight in {weightUnitName(weightUnit)}</span>
              <WeightInput
                ref={weightField}
                form={weightFormId}
                weightKg={weight}
                disabled={saving || busy}
                aria-label={`Bodyweight in ${weightUnitName(weightUnit)}`}
                style={
                  {
                    '--bw-chars': `${Math.max(weightInputValue(weight, weightUnit).length, 1)}ch`,
                  } as CSSProperties
                }
                onInput={() => {
                  weightEntered.current = true;
                }}
                onWeightChange={(kg) => {
                  setWeight(kg);
                  setError(null);
                }}
              />
              <b aria-hidden="true">{weightUnit}</b>
            </label>
            <button
              type="button"
              className="stepper"
              onClick={() => nudge(0.1)}
              aria-label={`Increase by 0.1 ${weightUnit}`}
              disabled={saving || busy}
            >
              +
            </button>
            {!headerSave && (
              <button
                form={weightFormId}
                aria-label={
                  saving
                    ? 'Saving weight'
                    : todayBodyweight === null
                      ? 'Log weight'
                      : 'Update weight'
                }
                title={todayBodyweight === null ? 'Log weight' : 'Update weight'}
                aria-busy={saving}
                className="pulse-button primary"
                type="submit"
                disabled={saving || busy}
              >
                <Icon name="check" />
              </button>
            )}
          </div>
        </section>
      )}
      {onSaveBodyFat && mode !== 'weight' && (
        <section className="quick-check-in-row body-fat-check-in" aria-label="Body fat check-in">
          <header className="quick-check-in-heading">
            {(combined || headerSave) && <h3>Body fat</h3>}
            <CheckInStatus prior={priorBodyFat} today={todayBodyFat} missing={missing} unit="%" />
          </header>
          <div className={`quick-bodyweight-form${singleButton ? ' is-shared' : ''}`}>
            <button
              className="stepper"
              type="button"
              aria-label="Decrease body fat by 0.1%"
              disabled={saving || busy}
              onClick={() => nudgeFat(-0.1)}
            >
              −
            </button>
            <label>
              <span className="sr-only">Body fat percentage</span>
              <input
                type="number"
                inputMode="decimal"
                min="1"
                max="70"
                step="0.1"
                placeholder="—"
                aria-label="Body fat percentage"
                form={singleButton ? weightFormId : fatFormId}
                disabled={saving || busy}
                value={bodyFat}
                style={{ '--bw-chars': `${Math.max(bodyFat.length, 1)}ch` } as CSSProperties}
                onInput={() => {
                  bodyFatEntered.current = true;
                }}
                onChange={(event) => {
                  setBodyFat(event.target.value);
                  setError(null);
                }}
              />
              <b aria-hidden="true">%</b>
            </label>
            <button
              className="stepper"
              type="button"
              aria-label="Increase body fat by 0.1%"
              disabled={saving || busy}
              onClick={() => nudgeFat(0.1)}
            >
              +
            </button>
            {!headerSave && (
              <button
                form={fatFormId}
                aria-label={
                  saving
                    ? 'Saving body fat'
                    : todayBodyFat === null
                      ? 'Log body fat'
                      : 'Update body fat'
                }
                title={todayBodyFat === null ? 'Log body fat' : 'Update body fat'}
                aria-busy={saving}
                className="pulse-button primary"
                type="submit"
                disabled={saving || busy || todayBodyweight === null}
              >
                <Icon name="check" />
              </button>
            )}
          </div>
          {!singleButton && todayBodyweight === null && (
            <p className="quick-check-in-hint">Log today’s body weight first.</p>
          )}
        </section>
      )}
      {undo && undo.version === undoVersion && (
        <Toast
          id={undo.attempt}
          message={
            saving ? 'Undoing check-in…' : (undo.goalReached ?? checkInSavedMessage(undo.kind))
          }
          duration={undo.goalReached ? 'important' : undefined}
          action={{ label: 'Undo', run: undoSave }}
          busy={saving || busy}
          dismissLabel={
            undo.kind === 'fat'
              ? 'Dismiss body fat notification'
              : 'Dismiss body weight notification'
          }
          onDismiss={() => setUndo(null)}
        />
      )}
      {weighInQuestion.dialog}
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

export { TodaySkeleton } from './TodaySkeleton';

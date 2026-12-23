src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('homePendingReads.ts',[
("""export type HomeReads = Readonly<Record<HomeRead, HomeReadState>>;
""","""export type HomeReads = Readonly<Record<HomeRead, HomeReadState>>;
/** Why a read has nothing on screen. */
export type MissingRead = Exclude<HomeReadState, 'shown'>;
"""),
("""/** What a card says in place of its figures: the names of things a person has, "sets", "week". */
export function missingFigures(state: Exclude<HomeReadState, 'shown'>, name: string): string {""","""/** Why `name` is missing, or null once it is shown. */
export function missingRead(reads: HomeReads, name: HomeRead): MissingRead | null {
  const state = reads[name];
  return state === 'shown' ? null : state;
}

/** What a card says in place of its figures; `name` is what it shows, such as "sets". */
export function missingFigures(state: MissingRead, name: string): string {"""),
])
edit('ConsistencyCard.tsx',[
("""  trainingDays,
  weeks = CONSISTENCY_WEEKS,
}: {
  streak: number;
  /** Null while the workouts it counts are still on their way. */
  trainingDays: number | null;
""","""  trainingDays,
  failed = false,
  weeks = CONSISTENCY_WEEKS,
}: {
  streak: number;
  /** Null while the workouts it counts are still on their way, or if they `failed` to load. */
  trainingDays: number | null;
  failed?: boolean;
"""),
("""<b>{trainingDays ?? <PendingValue />}</b>""","""<b>{trainingDays ?? <PendingValue failed={failed} />}</b>"""),
("""        <b>{trainingDays === null ? <PendingValue /> : averagePerWeek(trainingDays, weeks)}</b>""","""        <b>
          {trainingDays === null ? (
            <PendingValue failed={failed} />
          ) : (
            averagePerWeek(trainingDays, weeks)
          )}
        </b>"""),
])
edit('MuscleSetsCard.tsx',[
("""  history = [],
  goal,
  goals,
  onOpenWorkout,
  onChangeGoal,
}: {
  weeklySets: MuscleSetsWeek | null | undefined;
""","""  history = [],
  missing = null,
  goal,
  goals,
  onOpenWorkout,
  onChangeGoal,
}: {
  weeklySets: MuscleSetsWeek | null | undefined;
  /** Set while the sets are still on their way, or could not be loaded. */
  missing?: MissingRead | null;
"""),
("""          {current ? 'No working sets logged yet this week.' : 'No working sets logged that week.'}
""","""          {missing
            ? missingFigures(missing, 'sets')
            : current
              ? 'No working sets logged yet this week.'
              : 'No working sets logged that week.'}
"""),
("""import { Icon } from './Icon';
import {
  contributionDetail,""","""import { missingFigures, type MissingRead } from './homePendingReads';
import { Icon } from './Icon';
import {
  contributionDetail,"""),
])
edit('HomeInsightCards.tsx',[("import type { CardioDistanceSettings, ExerciseSpotlightSettings } from './homeLayout';\n","import type { CardioDistanceSettings, ExerciseSpotlightSettings } from './homeLayout';\nimport { missingFigures, type MissingRead } from './homePendingReads';\n"),
("""export function BodyGoalCard({
  measurements,
""","""export function BodyGoalCard({
  measurements,
  missing = null,
"""),
("""}: {
  measurements: BodyMeasurement[];
  today: string;
  weightUnit: WeightUnit;
  revision?: unknown;
  onOpenBody: () => void;
""","""}: {
  measurements: BodyMeasurement[];
  /** Set while the check-ins are still on their way, or could not be loaded. */
  missing?: MissingRead | null;
  today: string;
  weightUnit: WeightUnit;
  revision?: unknown;
  onOpenBody: () => void;
"""),
("""      ) : !progress ? (
        <p className="pulse-empty-line">Log your weight to see your progress.</p>""","""      ) : !progress ? (
        <p className="pulse-empty-line">
          {missing
            ? missingFigures(missing, 'check-ins')
            : 'Log your weight to see your progress.'}
        </p>"""),
("""export function MuscleFreshnessCard({ muscles }: { muscles: MuscleFreshness[] }) {""","""export function MuscleFreshnessCard({
  muscles,
  missing = null,
}: {
  muscles: MuscleFreshness[];
  /** Set while the sets they come from are still on their way, or could not be loaded. */
  missing?: MissingRead | null;
}) {"""),
("""        <p className="pulse-empty-line">Log a workout to see which muscles are fresh.</p>""","""        <p className="pulse-empty-line">
          {missing
            ? missingFigures(missing, 'sets')
            : 'Log a workout to see which muscles are fresh.'}
        </p>"""),
("""  you,
  workouts,
  today,
  weekStartDay,
  revision,
  onOpenFriend,
  onOpenSocial,
  onChooseSharing,
}: {
  active: boolean;
  you: Pick<User, 'display_name' | 'username' | 'profile_photo_url' | 'profile_border'>;
  workouts: TrackedWorkout[];
""","""  you,
  workouts,
  missing = null,
  today,
  weekStartDay,
  revision,
  onOpenFriend,
  onOpenSocial,
  onChooseSharing,
}: {
  active: boolean;
  you: Pick<User, 'display_name' | 'username' | 'profile_photo_url' | 'profile_border'>;
  workouts: TrackedWorkout[];
  /** Set while your own workouts are still on their way, or could not be loaded. */
  missing?: MissingRead | null;
"""),
("""        <p className="pulse-empty-line">Add friends to compare your weeks.</p>
      ) : (""","""        <p className="pulse-empty-line">Add friends to compare your weeks.</p>
      ) : missing ? (
        <p className="pulse-empty-line">{missingFigures(missing, 'workouts')}</p>
      ) : ("""),
])
edit('TodayScreen.tsx',[
("""import type { HomePendingReads } from './homePendingReads';
""","""import {
  HOME_READS,
  HOME_READS_SHOWN,
  homeReadNotice,
  missingFigures,
  missingRead,
  type MissingRead,
} from './homePendingReads';
import { HomeReadProblem, type HomeReadsView } from './HomeReadProblem';
"""),
("""  /** Reads still on their way at opening; figures worked out from them show a placeholder. */
  pending?: HomePendingReads;
""","""  /** Where Home's reads stand; figures worked out from a missing one are never shown as 0. */
  homeReads?: HomeReadsView;
"""),
("""  personalRecords,
  pending,
  categoryColors,""","""  personalRecords,
  homeReads,
  categoryColors,"""),
("""  const workoutsPending = pending?.workouts ?? false;
  const recordsPending = pending?.records ?? false;
  const checkInsPending = pending?.checkIns ?? false;
""","""  const reads = homeReads?.reads ?? HOME_READS_SHOWN;
  const dashboardMissing = missingRead(reads, 'dashboard');
  const workoutsMissing = missingRead(reads, 'workouts');
  const recordsMissing = missingRead(reads, 'records');
  const checkInsMissing = missingRead(reads, 'checkIns');
  // Without the dashboard, whether there is a split is unknown, so neither is claimed.
  const splitLabel = recommendation?.split_name
    ? 'Edit split'
    : dashboardMissing
      ? 'Split'
      : 'Set up split';
"""),
("""                {recordsPending ? <PendingValue /> : formatTotal(data ? strengthRecordCount : null)}
""","""                {recordsMissing ? (
                  <PendingValue failed={recordsMissing === 'failed'} />
                ) : (
                  formatTotal(data ? strengthRecordCount : null)
                )}
"""),
("""                    {recommendation?.split_name ? 'Edit split' : 'Set up split'}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="next-session-head">""","""                    {splitLabel}
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="next-session-head">"""),
("""                  {recommendation?.split_name ? 'Edit split' : 'Set up split'}
""","""                  {splitLabel}
"""),
("""          ) : !isRestDay && !recommendation?.split_name ? (""","""          ) : !isRestDay &&
            !recommendation?.split_name &&
            !dashboardMissing &&
            !(recommendation && workoutsMissing) ? ("""),
("""          {workoutsPending ? (
            <>
              {workoutWeeks}-wk avg <PendingValue />
            </>""","""          {workoutsMissing ? (
            <>
              {workoutWeeks}-wk avg <PendingValue failed={workoutsMissing === 'failed'} />
            </>"""),
("""          values={workoutsPending ? [] : workoutHistory}""","""          values={workoutsMissing ? [] : workoutHistory}"""),
("""        <strong>{workoutsPending ? <PendingValue /> : (cardioSessionsThisWeek ?? '–')}</strong>""","""        <strong>
          {workoutsMissing ? (
            <PendingValue failed={workoutsMissing === 'failed'} />
          ) : (
            (cardioSessionsThisWeek ?? '–')
          )}
        </strong>"""),
("""          {workoutsPending ? (
            <>
              {cardioWeeks}-wk avg <PendingValue />
            </>""","""          {workoutsMissing ? (
            <>
              {cardioWeeks}-wk avg <PendingValue failed={workoutsMissing === 'failed'} />
            </>"""),
("""          values={workoutsPending ? [] : cardioHistory}""","""          values={workoutsMissing ? [] : cardioHistory}"""),
("""        <span>Body weight</span>
        <strong>
          {checkInsPending ? (
            <PendingValue wide />""","""        <span>Body weight</span>
        <strong>
          {checkInsMissing ? (
            <PendingValue wide failed={checkInsMissing === 'failed'} />"""),
("""        <em>
          {checkInsPending ? (
            <PendingValue wide />
          ) : (""","""        <em>
          {checkInsMissing === 'failed' ? (
            'Not loaded'
          ) : checkInsMissing ? (
            <PendingValue wide />
          ) : ("""),
("""          workouts: workoutsPending ? null : workoutsThisWeek,
          cardio: workoutsPending ? null : cardioSessionsThisWeek,""","""          workouts: workoutsMissing ? null : workoutsThisWeek,
          cardio: workoutsMissing ? null : cardioSessionsThisWeek,"""),
("""        week={thisWeek}
        calendar={
          <>
            <ConsistencyStats
              streak={data?.current_streak ?? 0}
              trainingDays={workoutsPending ? null : trainingDays}
              weeks={consistencyWeeks(data?.history?.first_workout_date, today)}
            />
            {calendar}
          </>
        }""","""        week={dashboardMissing ? <MissingLine state={dashboardMissing} name="week" /> : thisWeek}
        calendar={
          dashboardMissing ? (
            <MissingLine state={dashboardMissing} name="calendar" />
          ) : (
            <>
              <ConsistencyStats
                streak={data?.current_streak ?? 0}
                trainingDays={workoutsMissing ? null : trainingDays}
                failed={workoutsMissing === 'failed'}
                weeks={consistencyWeeks(data?.history?.first_workout_date, today)}
              />
              {calendar}
            </>
          )
        }"""),
("""        history={muscleSets?.history ?? data?.weekly_sets_history}
        goal={muscleSetGoal}""","""        history={muscleSets?.history ?? data?.weekly_sets_history}
        missing={dashboardMissing}
        goal={muscleSetGoal}"""),
("""        <strong>
          {checkInsPending ? (
            <PendingValue />""","""        <strong>
          {checkInsMissing ? (
            <PendingValue failed={checkInsMissing === 'failed'} />"""),
("""          {checkInsPending ? (
            <PendingValue wide />
          ) : (
            bodyweightTrendCaption""","""          {checkInsMissing === 'failed' ? (
            missingFigures(checkInsMissing, 'check-ins')
          ) : checkInsMissing ? (
            <PendingValue wide />
          ) : (
            bodyweightTrendCaption"""),
("""        latestBodyFat={latestBodyFat}
        {...checkIns}""","""        latestBodyFat={latestBodyFat}
        missing={checkInsMissing}
        {...checkIns}"""),
("""        {recordsPending ? (
          <RecordListPlaceholder withBodyweight={checkInsPending || measurements.length > 0} />
        ) : records.length ? (""","""        {recordsMissing === 'failed' ? (
          <MissingLine state={recordsMissing} name="records" />
        ) : recordsMissing ? (
          <RecordListPlaceholder withBodyweight={!!checkInsMissing || measurements.length > 0} />
        ) : records.length ? ("""),
("""      <BodyGoalCard
        measurements={measurements}
""","""      <BodyGoalCard
        measurements={measurements}
        missing={checkInsMissing}
"""),
("""<MuscleFreshnessCard muscles={freshMuscles} />""","""<MuscleFreshnessCard muscles={freshMuscles} missing={dashboardMissing} />"""),
("""        you={profile}
        workouts={workouts}
""","""        you={profile}
        workouts={workouts}
        missing={workoutsMissing}
"""),
("""/**
 * Recent records while the records are still on their way""","""/** A card's figures, while they are on their way or once they could not be loaded. */
function MissingLine({ state, name }: { state: MissingRead; name: string }) {
  return <p className="pulse-empty-line">{missingFigures(state, name)}</p>;
}

/**
 * Recent records while the records are still on their way"""),
("""      {home.loadError && (
        <p className="inline-error" role="alert">
          Could not load your saved layout.{' '}
          <button type="button" className="pulse-button link small" onClick={home.retry}>
            Retry
          </button>
        </p>
      )}
""","""      {homeReads && <HomeReadProblem view={homeReads} names={HOME_READS} />}
      {/* Try again on that card asks for the layout too. */}
      {home.loadError && !(homeReads && homeReadNotice(reads, HOME_READS, homeReads.wait)) && (
        <p className="inline-error" role="alert">
          Could not load your saved layout.{' '}
          <button type="button" className="pulse-button link small" onClick={home.retry}>
            Retry
          </button>
        </p>
      )}
"""),
("""function CheckInStatus({
  prior,
  today,
  unit,
}: {
  prior: number | null;
  today: number | null;
  unit: string;
}) {""","""function CheckInStatus({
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
}) {"""),
("""  const change = checkInChange(prior, today);
  return (""","""  const change = checkInChange(prior, today);
  const unknown = missing !== null && prior === null && today === null;
  return ("""),
("""      aria-label={[
        ...(prior === null ? [] : [`Prior: ${format(prior)}`]),
        today === null ? 'Not logged today' : `Saved today: ${format(today)}`,
      ].join('; ')}
    >
      {today === null ? (""","""      aria-label={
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
      ) : today === null ? ("""),
("""  latestBodyFat = null,
  todayBodyFat = null,
  onSave,
  onSaveBodyFat,
}: {
  mode?: BodyCheckInMode;""","""  latestBodyFat = null,
  todayBodyFat = null,
  missing = null,
  onSave,
  onSaveBodyFat,
}: {
  mode?: BodyCheckInMode;"""),
("""  todayBodyFat?: number | null;
  onSave: (weight: number, bodyFat?: number) => Promise<UndoBodyweightCheckIn>;
  onSaveBodyFat?: (bodyFat: number) => Promise<UndoBodyweightCheckIn>;
}) {""","""  todayBodyFat?: number | null;
  /** Set while the check-ins are still on their way, or could not be loaded. */
  missing?: MissingRead | null;
  onSave: (weight: number, bodyFat?: number) => Promise<UndoBodyweightCheckIn>;
  onSaveBodyFat?: (bodyFat: number) => Promise<UndoBodyweightCheckIn>;
}) {"""),
("""              today={todayBodyweight === null ? null : weightFromKg(todayBodyweight, weightUnit)}
""","""              today={todayBodyweight === null ? null : weightFromKg(todayBodyweight, weightUnit)}
              missing={missing}
"""),
("""            <CheckInStatus prior={priorBodyFat} today={todayBodyFat} unit="%" />""","""            <CheckInStatus prior={priorBodyFat} today={todayBodyFat} missing={missing} unit="%" />"""),
])

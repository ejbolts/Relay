src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('HistoryScreen.tsx',[
("""  dataRevision,
  workouts,
  syncingWorkoutIds = [],
""","""  dataRevision,
  workouts,
  homeReads,
  syncingWorkoutIds = [],
"""),
("""  dataRevision: string | null;
  workouts: TrackedWorkout[];
  /** Finished workouts still syncing""","""  dataRevision: string | null;
  workouts: TrackedWorkout[];
  /** Where the dashboard and the workouts stand, so a missing one is never an empty log. */
  homeReads?: HomeReadsView;
  /** Finished workouts still syncing"""),
("""  const totalWorkouts = Math.max(""","""  const reads = homeReads?.reads ?? HOME_READS_SHOWN;
  // The dashboard has the calendar's days and the total; the sessions are the workouts.
  const dashboardMissing = missingRead(reads, 'dashboard');
  const workoutsMissing = missingRead(reads, 'workouts');
  const readProblem = homeReads && (
    <HomeReadProblem view={homeReads} names={SCREEN_READS.history} loadingLine />
  );
  const totalWorkouts = Math.max("""),
("""            eyebrow={`${totalWorkouts} ${totalWorkouts === 1 ? 'workout' : 'workouts'} logged`}
""","""            eyebrow={
              dashboardMissing
                ? 'Your workouts'
                : `${totalWorkouts} ${totalWorkouts === 1 ? 'workout' : 'workouts'} logged`
            }
"""),
("""              <section
                className="history-calendar-panel calendar-panel pulse-card"
                aria-label="Workout calendar"
              >""","""              {/* One card stands in for whichever of the calendar and the sessions is missing. */}
              {dashboardMissing ? readProblem : (
              <section
                className="history-calendar-panel calendar-panel pulse-card"
                aria-label="Workout calendar"
              >"""),
("""                  hiddenCategories={hiddenTypes}
                  onHiddenCategoriesChange={setHiddenTypes}
                />
              </section>
              {!workouts.length && !hasOlder && (""","""                  hiddenCategories={hiddenTypes}
                  onHiddenCategoriesChange={setHiddenTypes}
                />
              </section>
              )}
              {!dashboardMissing && workoutsMissing && readProblem}
              {!workoutsMissing && !workouts.length && !hasOlder && ("""),
("""              {(workouts.length > 0 || hasOlder) && (
                <div className="history-session-pages\"""","""              {(workouts.length > 0 || (hasOlder && !workoutsMissing)) && (
                <div className="history-session-pages\""""),
("""import { EmptyState } from './EmptyState';
""","""import { EmptyState } from './EmptyState';
import { HOME_READS_SHOWN, missingRead, SCREEN_READS } from './homePendingReads';
import { HomeReadProblem, type HomeReadsView } from './HomeReadProblem';
"""),
])
edit('BodyCompositionScreen.tsx',[
("""  dataRevision = null,
  measurements,
  onSave,""","""  dataRevision = null,
  measurements,
  homeReads,
  onSave,"""),
("""  dataRevision?: string | null;
  measurements: BodyMeasurement[];
  onSave: (payload: {""","""  dataRevision?: string | null;
  measurements: BodyMeasurement[];
  /** Where the check-ins stand, so ones that are missing are never "0 check-ins". */
  homeReads?: HomeReadsView;
  onSave: (payload: {"""),
("""        eyebrow={`${measurements.length} ${measurements.length === 1 ? 'check-in' : 'check-ins'}${latest ? ` · latest ${dayMonth(latest.measurement_date)}` : ''}`}
""","""        eyebrow={
          checkInsMissing
            ? 'Your check-ins'
            : `${measurements.length} ${measurements.length === 1 ? 'check-in' : 'check-ins'}${latest ? ` · latest ${dayMonth(latest.measurement_date)}` : ''}`
        }
"""),
("""      {measurements.length > 1 && (
        <section className="pulse-card body-trend-panel">""","""      {homeReads && (
        <HomeReadProblem view={homeReads} names={SCREEN_READS.body} loadingLine />
      )}
      {measurements.length > 1 && (
        <section className="pulse-card body-trend-panel">"""),
("""        {!historyCount && <p className="body-empty">Your first check-in will appear here.</p>}
""","""        {!historyCount && (
          <p className="body-empty">
            {checkInsMissing
              ? missingFigures(checkInsMissing, 'check-ins')
              : 'Your first check-in will appear here.'}
          </p>
        )}
"""),
("""import { LandscapeChartFrame }""","""import { HOME_READS_SHOWN, missingFigures, missingRead, SCREEN_READS } from './homePendingReads';
import { HomeReadProblem, type HomeReadsView } from './HomeReadProblem';
import { LandscapeChartFrame }"""),
("""  const weightUnit = useWeightUnit();
  // Read ahead at opening""","""  const weightUnit = useWeightUnit();
  const checkInsMissing = missingRead(homeReads?.reads ?? HOME_READS_SHOWN, 'checkIns');
  // Read ahead at opening"""),
])

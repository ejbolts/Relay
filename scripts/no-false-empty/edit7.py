src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('homePendingReads.ts',[
("""/** The reads Home, Training and Body draw their own figures from. */
export const HOME_READS = ['dashboard', 'workouts', 'records', 'checkIns'] as const;
export type HomeRead = (typeof HOME_READS)[number];

""",""),
("""/**
 * What the app knows of the reads""","""import type { TrainingRead } from './trainingRefreshRetry';

/**
 * What the app knows of the reads"""),
("""export type HomeReads = Readonly<Record<HomeRead, HomeReadState>>;""","""export type HomeReads = Readonly<Record<TrainingRead, HomeReadState>>;"""),
("""  dashboard: state,
  workouts: state,
  records: state,
  checkIns: state,
});""","""  dashboard: state,
  exercises: state,
  workouts: state,
  checkIns: state,
  records: state,
});"""),
("""  dashboard: HOME_READS,
  history: ['dashboard', 'workouts'],
  body: ['checkIns'],
} as const satisfies Record<string, readonly HomeRead[]>;""","""  dashboard: ['dashboard', 'workouts', 'checkIns', 'records'],
  history: ['dashboard', 'workouts'],
  progress: ['exercises'],
  body: ['checkIns'],
} as const satisfies Record<string, readonly TrainingRead[]>;"""),
("""const READ_NAMES: Record<HomeRead, string> = {
  dashboard: 'training',
""","""const READ_NAMES: Record<TrainingRead, string> = {
  dashboard: 'training',
  exercises: 'exercises',
"""),
])
s=open(root+'homePendingReads.ts').read().replace('HomeRead[]','TrainingRead[]').replace('name: HomeRead)','name: TrainingRead)')
open(root+'homePendingReads.ts','w').write(s)
s=open(root+'HomeReadProblem.tsx').read()
s=s.replace("import { homeReadNotice, type HomeRead, type HomeReads, type HomeWait } from './homePendingReads';","import { homeReadNotice, type HomeReads, type HomeWait } from './homePendingReads';").replace("import { LoadProblem } from './LoadProblem';\n","import { LoadProblem } from './LoadProblem';\nimport type { TrainingRead } from './trainingRefreshRetry';\n").replace('readonly HomeRead[]','readonly TrainingRead[]')
open(root+'HomeReadProblem.tsx','w').write(s)
edit('App.tsx',[
("""  HOME_READS,
  HOME_READS_WAITING,""","""  HOME_READS_WAITING,"""),
("""  type HomeRead,
  type HomeReadState,""","""  type HomeReadState,"""),
("""...names: HomeRead[])""","""...names: TrainingRead[])"""),
("""HOME_READS.some((read) => homeReads""","""TRAINING_READS.some((read) => homeReads"""),
("""(read: HomeRead) =>""","""(read: TrainingRead) =>"""),
("""markHomeReads('waiting', ...HOME_READS);""","""markHomeReads('waiting', ...TRAINING_READS);"""),
("""              setExerciseCatalogue({ exercises: nextExercises, loaded: true, error: null });
""","""              setExerciseCatalogue({ exercises: nextExercises, loaded: true, error: null });
              markHomeReads('shown', 'exercises');
"""),
("""                error: reason instanceof Error ? reason.message : 'Could not load your exercises.',
              }));
              throw reason;""","""                error: reason instanceof Error ? reason.message : 'Could not load your exercises.',
              }));
              return readFailed('exercises')(reason);"""),
("""      markHomeReads('shown', 'workouts', 'records', 'checkIns');""","""      markHomeReads('shown', 'exercises', 'workouts', 'records', 'checkIns');"""),
])
edit('TodayScreen.tsx',[
("""  HOME_READS,
  HOME_READS_SHOWN,""","""  HOME_READS_SHOWN,"""),
("""  missingRead,
  type MissingRead,""","""  missingRead,
  SCREEN_READS,
  type MissingRead,"""),
("""names={HOME_READS}""","""names={SCREEN_READS.dashboard}"""),
("""homeReadNotice(reads, HOME_READS, homeReads.wait)""","""homeReadNotice(reads, SCREEN_READS.dashboard, homeReads.wait)"""),
])
edit('HistoryScreen.tsx',[
("""            exerciseLibrary={exerciseLibrary}
            dataRevision={dataRevision}
            exercises={exercises}
""","""            exerciseLibrary={exerciseLibrary}
            dataRevision={dataRevision}
            exercises={exercises}
            exercisesProblem={
              homeReads && missingRead(reads, 'exercises') ? (
                <HomeReadProblem view={homeReads} names={SCREEN_READS.progress} loadingLine />
              ) : undefined
            }
"""),
])
edit('ProgressScreen.tsx',[
("""  dataRevision = null,
  exercises,
  personalRecords,""","""  dataRevision = null,
  exercises,
  exercisesProblem,
  personalRecords,"""),
("""  exercises: Exercise[];
  measurements: BodyMeasurement[];""","""  exercises: Exercise[];
  /** Says that the exercises are missing, while they are. */
  exercisesProblem?: ReactNode;
  measurements: BodyMeasurement[];"""),
("""            exercises={libraryExercises}
""","""            exercises={libraryExercises}
            exercisesProblem={exercisesProblem}
"""),
("""        {!strengthExercises.length && (
          <EmptyState""","""        {exercisesProblem}
        {!strengthExercises.length && !exercisesProblem && (
          <EmptyState"""),
])
edit('ExerciseLibraryList.tsx',[
("""export function ExerciseLibraryList({
  exercises,
""","""export function ExerciseLibraryList({
  exercises,
  exercisesProblem,
"""),
("""}: {
  exercises: Exercise[];
  library: ExerciseLibraryState;
""","""}: {
  exercises: Exercise[];
  /** Says that the exercises are missing, while they are; cardio is still listed. */
  exercisesProblem?: ReactNode;
  library: ExerciseLibraryState;
"""),
("""      {loading && summaries === null && (""","""      {exercisesProblem}
      {loading && summaries === null && !exercisesProblem && ("""),
("""      {error && (
        <div className="exercise-progress-error" role="alert">
          Could not load exercise trends.""","""      {error && !exercisesProblem && (
        <div className="exercise-progress-error" role="alert">
          Could not load exercise trends."""),
("""      {!list.length && (
        <p className="exercise-list-status" role="status">""","""      {!list.length && !exercisesProblem && (
        <p className="exercise-list-status" role="status">"""),
])

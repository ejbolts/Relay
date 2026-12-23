import sys
sys.argv=['x']
src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('App.tsx',[
("""  HOME_READS,
  NO_HOME_READS_SHOWN,
  pendingHomeReads,
  withHomeReadsShown,
  type HomeRead,
} from './homePendingReads';""","""  HOME_READS,
  HOME_READS_WAITING,
  SCREEN_READS,
  STILL_LOADING_AFTER_MS,
  withHomeReads,
  type HomeRead,
  type HomeReadState,
  type HomeWait,
} from './homePendingReads';"""),
("""  const refreshingDataRef = useRef(0);
""","""  const refreshingDataRef = useRef(0);
  /** Ends the reads of the last refresh once a newer one replaces it. */
  const trainingReadsRef = useRef<AbortController | null>(null);
"""),
("""  // Which of Home's own reads are on screen, so figures still waiting on one are not shown as 0.
  const [homeReadsShown, setHomeReadsShown] = useState(NO_HOME_READS_SHOWN);
  const showHomeReads = (...reads: HomeRead[]) =>
    setHomeReadsShown((current) => withHomeReadsShown(current, ...reads));
""","""  // Where each of Home's reads stands, so nothing unknown is shown as a zero or as empty.
  const [homeReads, setHomeReads] = useState(HOME_READS_WAITING);
  /** The same, from the moment it is decided; a transition shows it a little later. */
  const homeReadsRef = useRef(homeReads);
  const markHomeReads = (state: HomeReadState, ...names: HomeRead[]) => {
    const next = withHomeReads(homeReadsRef.current, state, ...names);
    if (next === homeReadsRef.current) return;
    homeReadsRef.current = next;
    setHomeReads((current) => withHomeReads(current, state, ...names));
  };
  const [homeWait, setHomeWait] = useState<HomeWait>('opening');
  const awaitingReads = loading || HOME_READS.some((read) => homeReads[read] === 'waiting');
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
  /** Settles once this device's saved copies are on screen, or there turn out to be none. */
  const savedCopiesRef = useRef<Promise<unknown>>(Promise.resolve());
  /** Ends the opening, once a refresh has run its course. */
  const openingOverRef = useRef<(() => void) | null>(null);
"""),
("""  const homeConfirmedRef = useRef(homeConfirmed);
  homeConfirmedRef.current = homeConfirmed;
  /** A start chosen before Home's figures were confirmed. It runs once they are. */
""","""  // A start waits for the confirmed figures only while they can be expected shortly.
  const startsReady = homeConfirmed || homeWait !== 'opening';
  const startsReadyRef = useRef(startsReady);
  startsReadyRef.current = startsReady;
  /** A start chosen before Home's figures were confirmed. It runs once they are. */
"""),
("""    const current = () => generation === refreshGenerationRef.current && cacheScope.isCurrent();
    const refresh = async () => {
      const early =
        opening && !knownRevision ? api.startOpeningReads(historyStartRef.current) : null;
""","""    const current = () => generation === refreshGenerationRef.current && cacheScope.isCurrent();
    // The refresh this one replaces would have its answers ignored, so its reads end here
    // instead of asking a slow server for the same things twice.
    trainingReadsRef.current?.abort(new Error('A newer refresh replaced this one.'));
    const reads = new AbortController();
    trainingReadsRef.current = reads;
    const { signal } = reads;
    // A read that failed has nothing more to wait for. This device's copies come first, so a
    // server that fails at once does not flash a problem they are about to answer.
    const readFailed = (read: HomeRead) => (reason: unknown) => {
      void savedCopiesRef.current.then(() => {
        if (current()) markHomeReads('failed', read);
      });
      throw reason;
    };
    const refresh = async () => {
      const early =
        opening && !knownRevision ? api.startOpeningReads(historyStartRef.current, signal) : null;
"""),
("""            : await api.workoutRevision().catch(() => null);""","""            : await api.workoutRevision(signal).catch(() => null);"""),
("""          if (current()) startTransition(() => setDashboard((previous) => previous ?? preview));
""","""          if (!current()) return;
          startTransition(() => {
            setDashboard((previous) => previous ?? preview);
            markHomeReads('shown', 'dashboard');
          });
"""),
("""      let loadedWorkouts: TrackedWorkout[] = [];
      // Home's reads whose answers this refresh put on screen (each with its own figures).
      const delivered = new Set<HomeRead>();
""","""      let loadedWorkouts: TrackedWorkout[] = [];
"""),
("""          takeEarly('dashboard', () => api.dashboard(windowStart)).then((nextDashboard) => {
            if (!current()) return;
            fromServer('dashboard', nextDashboard);
            dashboardDateRef.current = dashboardRequestDate;
            startTransition(() =>
              setDashboard((current) => {
                const olderDays = keepLoadedBefore(
                  current?.heatmap ?? [],
                  windowStart,
                  historyStartRef.current,
                );
                return olderDays.length
                  ? { ...nextDashboard, heatmap: [...olderDays, ...nextDashboard.heatmap] }
                  : nextDashboard;
              }),
            );
""","""          takeEarly('dashboard', () => api.dashboard(windowStart, signal)).then((nextDashboard) => {
            if (!current()) return;
            fromServer('dashboard', nextDashboard);
            dashboardDateRef.current = dashboardRequestDate;
            const show = () => {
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
"""),
("""            } else setHistoryBaselines(null);
          }),
        ),""","""            } else setHistoryBaselines(null);
          }, readFailed('dashboard')),
        ),"""),
("""takeEarly('exercises', () => api.listExercises())""","""takeEarly('exercises', () => api.listExercises(signal))"""),
("""            ? api.listWorkouts(windowStart, revision.revision)
            : api.listWorkouts(windowStart)
          ).then((nextWorkouts) => {""","""            ? api.listWorkouts(windowStart, revision.revision, signal)
            : api.listWorkouts(windowStart, undefined, signal)
          ).then((nextWorkouts) => {"""),
("""              showHomeReads('workouts');
            });
            delivered.add('workouts');
          }),
""","""              markHomeReads('shown', 'workouts');
            });
          }, readFailed('workouts')),
"""),
("""          api.listBodyMeasurements().then((nextMeasurements) => {""","""          api.listBodyMeasurements(signal).then((nextMeasurements) => {"""),
("""              showHomeReads('checkIns');
            });
            delivered.add('checkIns');
          }),
""","""              markHomeReads('shown', 'checkIns');
            });
          }, readFailed('checkIns')),
"""),
("""          takeEarly('records', () => api.listPersonalRecords()).then((nextRecords) => {""","""          takeEarly('records', () => api.listPersonalRecords(undefined, signal)).then((nextRecords) => {"""),
("""              showHomeReads('records');
            });
            delivered.add('records');
          }),
""","""              markHomeReads('shown', 'records');
            });
          }, readFailed('records')),
"""),
("""      if (!current()) return;
      // A read that failed has nothing more to wait for, so Home shows what it has, as before.
      // Answered reads are marked with their own answers above, never ahead of them.
      const undelivered = HOME_READS.filter((read) => !delivered.has(read));
      if (undelivered.length) showHomeReads(...undelivered);
""","""      if (!current()) return;
      const failures = results.flatMap((result, index) =>
        result.status === 'rejected'
          ? [{ read: TRAINING_READS[index], reason: result.reason as unknown }]
          : [],
      );
      // Whether a failure leaves anything unknown depends on this device's copies.
      if (failures.length) await savedCopiesRef.current;
      if (!current()) return;
"""),
("""      const firstFailure = results.find(
        (result, index): result is PromiseRejectedResult =>
          result.status === 'rejected' &&
          // Recovery already explains catalogue failures and provides the retry action.
          (index !== 1 || (activeWorkoutStartedAt === null && tab !== 'log')),
      );

      if (manual && owed.length && !firstFailure)
        showToast({ message: 'Showing saved data. Try refreshing again.', variant: 'warning' });
""","""      const onScreen = SCREEN_READS[currentTabRef.current] ?? [];
      const firstFailure = failures.find(({ read }) =>
        read === 'exercises'
          ? // Recovery already explains catalogue failures and provides the retry action.
            activeWorkoutStartedAt === null && tab !== 'log'
          : // So does the screen's own card, for a read it has nothing to show for.
            !onScreen.includes(read) || homeReadsRef.current[read] === 'shown',
      );

      if (manual && owed.length && !failures.length)
        showToast({ message: 'Showing saved data. Try refreshing again.', variant: 'warning' });
"""),
("""      setLoading(false);
    };

    refreshingDataRef.current += 1;""","""      // With the answers themselves: ahead of them, Home would show figures it does not have.
      startTransition(() => setLoading(false));
    };

    refreshingDataRef.current += 1;"""),
("""      else await refresh();
    } finally {
      refreshingDataRef.current -= 1;
    }
  }
""","""      else await refresh();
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
    markHomeReads('waiting', ...HOME_READS);
    setHomeWait('again');
    void refreshData({ manual: true, activityLabel: null });
  }
  const homeReadsView = { reads: homeReads, wait: homeWait, onRetry: retryHomeReads };
"""),
("""    const refreshed = () => {
      refreshedRef.current = true;
      updated?.();
      if (cancelled) return;
""","""    const refreshed = () => {
      openingOverRef.current = null;
      refreshedRef.current = true;
      updated?.();
      if (cancelled) return;
"""),
("""    void Promise.all([
      readDashboardCache().catch(() => null),""","""    openingOverRef.current = refreshed;
    savedCopiesRef.current = Promise.all([
      readDashboardCache().catch(() => null),"""),
("""      if (cachedDashboard) setDashboard((current) => current ?? cachedDashboard);
      if (!saved || refreshedRef.current) return;
      const answered = answeredRef.current;
""","""      if (cachedDashboard) {
        setDashboard((current) => current ?? cachedDashboard);
        markHomeReads('shown', 'dashboard');
      }
      if (!saved) return;
      // Read by read, so a copy that comes after the server's answers still fills in for one
      // that failed.
      const answered = answeredRef.current;
"""),
("""      showHomeReads('workouts', 'records', 'checkIns');
      setLoading(false);
""","""      markHomeReads('shown', 'workouts', 'records', 'checkIns');
      setLoading(false);
"""),
("""        void refreshData({ knownRevision: startRevision, onRevision: opening, opening: true }).then(
          refreshed,
          refreshed,
        );
""","""        void refreshData({ knownRevision: startRevision, onRevision: opening, opening: true });
"""),
("""    if (homeConfirmedRef.current) {
      run();""","""    if (startsReadyRef.current) {
      run();"""),
("""    if (!homeConfirmed) return;
    const waiting = waitingStartRef.current;""","""    if (!startsReady) return;
    const waiting = waitingStartRef.current;"""),
("""    waiting?.run();
  }, [homeConfirmed]);""","""    waiting?.run();
  }, [startsReady]);"""),
("""    !(loading && dashboard === null) &&
""","""    !homeUnknown &&
"""),
("""          {loading &&
            tab !== 'dashboard' &&""","""          {stillOpening &&
            tab !== 'dashboard' &&"""),
("""              {loading && dashboard === null ? (""","""              {homeUnknown ? ("""),
("""                  pending={pendingHomeReads(homeReadsShown)}
""","""                  homeReads={homeReadsView}
"""),
("""          {!loading && (activeWorkoutStartedAt""","""          {!stillOpening && (activeWorkoutStartedAt"""),
("""          {!loading && (tab === 'body'""","""          {!stillOpening && (tab === 'body'"""),
("""                measurements={measurements}
                onSave={saveMeasurement}""","""                measurements={measurements}
                homeReads={homeReadsView}
                onSave={saveMeasurement}"""),
("""          {!loading && historyGroupVisited && (""","""          {!stillOpening && historyGroupVisited && ("""),
("""                workouts={shownWorkouts}
                syncingWorkoutIds={syncingWorkoutIds}""","""                workouts={shownWorkouts}
                homeReads={homeReadsView}
                syncingWorkoutIds={syncingWorkoutIds}"""),
("""          {!loading && tab === 'split' && (""","""          {!stillOpening && tab === 'split' && ("""),
("""          {!loading && (tab === 'settings'""","""          {!stillOpening && (tab === 'settings'"""),
("""            !(tab === 'dashboard' && home.editing) &&
            !loading &&""","""            !(tab === 'dashboard' && home.editing) &&
            !stillOpening &&"""),
])
edit('homePendingReads.ts',[("""/** What each screen draws from; its problem card speaks for these and no others. */
export const TRAINING_SCREEN_READS = ['dashboard', 'workouts'] as const;
export const BODY_SCREEN_READS = ['checkIns'] as const;
""","""/** What each screen (by its address) draws from. Its problem card speaks for these only. */
export const SCREEN_READS: Readonly<Record<string, readonly string[] | undefined>> = {
  dashboard: HOME_READS,
  history: ['dashboard', 'workouts'],
  body: ['checkIns'],
};
""")])

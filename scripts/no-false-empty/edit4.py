src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('App.tsx',[
("""      const failures = results.flatMap((result, index) =>
        result.status === 'rejected'
          ? [{ read: TRAINING_READS[index], reason: result.reason as unknown }]
          : [],
      );
      // Whether a failure leaves anything unknown depends on this device's copies.
      if (failures.length) await savedCopiesRef.current;
      if (!current()) return;
""","""      // Whether a failure leaves anything unknown depends on this device's copies.
      if (results.some((result) => result.status === 'rejected')) await savedCopiesRef.current;
      if (!current()) return;
"""),
("""      const onScreen = readsOnScreen(currentTabRef.current);
      const firstFailure = failures.find(({ read }) =>
        read === 'exercises'
          ? // Recovery already explains catalogue failures and provides the retry action.
            activeWorkoutStartedAt === null && tab !== 'log'
          : // So does the screen's own card, for a read it has nothing to show for.
            !onScreen.includes(read) || homeReadsRef.current[read] === 'shown',
      );

      if (manual && owed.length && !failures.length)
""","""      const firstFailure = results.find(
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
"""),
("""      if (!silent && firstFailure)
        showToast({""","""      if (!silent && firstFailure && !onCard)
        showToast({"""),
])
edit('firstHome.ts',[
("""  painted: Promise<void>;
  release: () => void;
}
""","""  painted: Promise<void>;
  release: () => void;
  /** Ends the preview: nothing shows it once the usual reads have taken over. */
  endPreview: () => void;
}
"""),
("""    previewDashboard: (start: string) => Promise<DashboardData>;""","""    previewDashboard: (start: string, signal: AbortSignal) => Promise<DashboardData>;"""),
("""  const dashboard = api.previewDashboard(start);
""","""  const preview = new AbortController();
  const endPreview = () => preview.abort(new Error('Home no longer needs its preview.'));
  const dashboard = api.previewDashboard(start, preview.signal);
"""),
("""painted, release };""","""painted, release, endPreview };"""),
("""  visit.release();
}""","""  visit.release();
  visit.endPreview();
}"""),
])
edit('api.ts',[("""  previewDashboard: (start: string) =>
    request<DashboardData>(
      `/api/dashboard?${new URLSearchParams({ on_date: localDate(), calendar_start: start, compact: '1' })}`,
    ),""","""  previewDashboard: (start: string, signal?: AbortSignal) =>
    request<DashboardData>(
      `/api/dashboard?${new URLSearchParams({ on_date: localDate(), calendar_start: start, compact: '1' })}`,
      signal && { signal },
    ),""")])

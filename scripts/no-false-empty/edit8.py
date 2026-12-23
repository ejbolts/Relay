src=open('/tmp/relay-review/no-false-empty/edit1.py').read().split("open(root+'LoadProblem.tsx'")[0]
exec(src)
edit('App.tsx',[
("""  const homeUnknown =
    dashboard === null && homeReads.dashboard === 'waiting' && homeWait === 'opening';
""","""  const homeUnknown =
    dashboard === null && homeReads.dashboard === 'waiting' && homeWait === 'opening';
  /** All of Home's reads are on screen; until then its zeros are not to be believed. */
  const homeKnown = SCREEN_READS.dashboard.every((read) => homeReads[read] === 'shown');
"""),
("""  readsOnScreen,
  STILL_LOADING_AFTER_MS,
""","""  readsOnScreen,
  SCREEN_READS,
  STILL_LOADING_AFTER_MS,
"""),
("""              homeConfirmed &&
              canShowPrompts &&""","""              homeConfirmed &&
              homeKnown &&
              canShowPrompts &&"""),
("""        !loading &&
        homeConfirmed &&
        !signingIn &&""","""        !loading &&
        homeConfirmed &&
        homeKnown &&
        !signingIn &&"""),
("""    loading,
    homeConfirmed,
    signingIn,""","""    loading,
    homeConfirmed,
    homeKnown,
    signingIn,"""),
("""                                : 'Some exercises in your saved workout are not available yet.'}{' '}""","""                                : activeDraft
                                  ? 'Some exercises in your saved workout are not available yet.'
                                  : 'Your exercises are still loading.'}{' '}"""),
("""                splitName={dashboard?.recommendation?.split_name ?? null}""","""                splitName={
                  homeReads.dashboard === 'shown'
                    ? (dashboard?.recommendation?.split_name ?? null)
                    : '–'
                }"""),
])

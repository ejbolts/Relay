# Review, round 2: the commits on #700 and #703 since the outside reviews, and #684 + #695 + #696 + #700 + #703 together
Reviewer: independent (did not build any of it). Started 24 Dec, 14:25 UTC. Findings are added as they are found; verdicts at the end.
Heads: #696 212dd7f5, #684 5285018d, #695 3dd8d9e9, #700 ab877d49, #703 15730ba7. Base develop 6b2d36a1.
Joint worktree: the five heads merge in that order without a conflict (c5ca7689), and the frontend builds.
Scripts and pictures: /tmp/relay-review/review-joint/

## Findings
- (machine very busy, load 50 to 70, so no time measured before 14:45 is worth anything)
- OK, joint, online, 390x844 (`review-joint/flow.mjs online`): workout of 10 March 2025 with two merged exercises, a warm-up and lighter back-off sets,
  found by search, opened, repeated: 10 suggested sets `40x10W 100x6 100x6 80x10 90x8 70x14 | 120x5 120x5 95x12 95x12`; each row showed that at its tick and the server
  saved exactly that (one movement per exercise, all ticked, one warm-up). No "- 2.5 / + 2.5" button on the logging screen, also with a set open.
- GitHub checks of the five heads: all four checks passed on each, all five mergeable.
- OK, joint, offline after the old session was opened, 390x844 (`flow.mjs offline`): same 10 sets suggested, shown, ticked; finished offline (kept in
  `gym-video-logger.finished-workouts.v1`), and after reconnecting the server had one new workout with exactly those sets.
- OK, joint, slow server (every answer 5 s late from the search on), 390x844 (`flow.mjs slow`): same 10 sets suggested, shown, ticked; `flow-slow.log`.
- The path search -> open -> repeat -> logged sets has NO automatic test on any branch (it cannot: #700 has no search, #703 no Repeat). Written: `AppSearchRepeat.test.tsx`
  (2 cases: with and without the server's older history), passes on the joint tree.
- OK, #700, server and shared rule against each other (`fuzz.mjs` on `fuzz.json`, made by a throw-away pytest through the real API): 40 random histories of up to 7 workouts,
  0 to 3 merges into one exercise, warm-up-only rows, unticked, drop, failed and cardio sets, same-day workouts, two cut-off dates: 482 suggestions from the
  condensed history equal those from the fully loaded history, none started twice, none lost a ticked set when the history is missing.
- OK, joint, online, session of Fri 2 Oct 2026 from the partly loaded week 28 Sep to 4 Oct (`DATE=2026-10-02 flow.mjs online`): opens at once with "Loading the rest of this week…" and no totals; repeated, logged, saved right.
- **F1, should-fix, #700 + #703 together: Repeat in an open search result shows nothing while it waits.** When the older history is still loading (or the app has just opened), Repeat waits up to
  about 5 s and says "Getting your latest training…" in the background bar. The search is a modal dialog, so that bar lies under it: `waiting.mjs` finds it in the page but not on top (`modal: true, onTop: false`),
  picture `shots/waiting-search-390x844.png`, 1.5 s after the tap: nothing has changed. A person taps again or leaves. In the list or a machine's history the bar shows. Fix: show the wait on the button itself (busy, "Starting…").
- Back after such a start: the search is still there with the session, its button now "Open current workout". Fine.
- OK, server: `stress.py 8403`, two devices saving, merging and deleting while two others search and read older history on the same account: all answers 200, no search result with half a workout,
  no session without sets, no error in the server's log. (Few rounds because of the load: about 32 searches, 69 history reads, 8 saves + 8 merges.)
- OK, older app with the new server (`old.mjs`: develop's own shared code reading the new server's answers): 227 summaries, 36 of them with several merged rows: all sets shown, in order, none twice.
  New app with an older server: `/api/workout-search` answers 404 there, so the search says it failed; repeat uses the session's own sets.
- **Merge order: #684 before (or with) #700.** Without #684's rule, ticking the repeated 100 kg set puts 100 kg on the 80 kg back-off set, so "log all suggested sets" saves other weights than were suggested
  (mutation 1 in `mutate.sh`: the joint test fails). That is develop's behaviour today, not new in #700, but Repeat makes it easy to meet.
- **F2, must-fix, #700: the older-history read is quadratic for an exercise that is only ever logged as warm-ups** (`tracker.py`, loop over `rows`: `next(... for x in sessions)` and `sum(... for x in sessions)` run for every set,
  and `sessions` keeps every session until two have a working set). Heavy sample account with one such exercise (3 warm-up sets in each of its 1,652 workouts, like a band warm-up before every session),
  `time_warm.py`, timing lane, CPU time median/min: develop 502/390 and 596/456 ms, #700 **4,582/3,082 ms**. The app reads this on every opening after a change; the server is small and the read holds one moment of the database meanwhile.
  Without such an exercise there is no difference (`time.log`: develop 546/432 and 482/400, #700 372/348 and 351/347 ms). Fix: keep the sessions by workout id and count those with a working set once.
  Suggested fix, tried: `/tmp/relay-review/review-joint/700-warmups-quadratic.patch` (applies on ab877d49): 627/534 ms on the same data instead of 4,582/3,082. Not pushed.
- Joint test, checked: `AppSearchRepeat.test.tsx` passes unchanged; the final version is being checked against three mutations (`mutate2.log`).
- OK, joint, offline from before the search, session of the partly loaded week (`DATE=2026-10-02 flow.mjs offline-first`): opens at once, no totals, "Only part of this week is saved on this device. The rest needs a connection.";
  repeated with all 10 sets. (My first try found the search screen itself missing offline: that page had been opened for the first time seconds before; once the app's files are stored, as on any phone in use, it opens.)
- OK, joint, older history that fails at once (`FAIL=exercise-history-baselines`): the old session's own 10 sets, saved right.
- The joint test notices each of three steps going wrong: own sets not carried (1 of 2 cases fails), only the first merged row carried (2 of 2), #684's rule removed (2 of 2). Patch: `/tmp/relay-review/review-joint/703-search-repeat.test.patch`.
  It belongs on **#703** (`feature/search-sessions`), after #684 and #700 are merged into it; alone on any branch it cannot pass.
- **F3, optional, #700:** after an older last session with only warm-ups, a planned 8 to 12 day now fills in 102.5 kg (from `latest_working`), but the line above the sets says only "Target 8–12 reps" instead of
  "… · try 102.5 kg": `WorkoutLoggerScreen.tsx:2320` still reads `.latest` (`hint.mjs`). Use `latest_working ?? latest` there; the native `loggerState.ts:583` too.
- **F4, optional, PR texts:** #700 and #703 do not say on GitHub that #696 must be merged first (both contain it, so nothing breaks; only the order is unclear).
- OK, joint, 185 lb x 12, 12, 8 on a planned 8 to 12 day (`pounds.mjs`, `pounds-late.mjs`): "stay at 185 lb" and rows of 185 lb, with loaded and with older history, list late, new phone. Develop, same data: "try 190 lb" and rows of 190 lb. 12, 12, 12 with a back-off set at 165 lb: 190 lb.
- **Old fault, also on develop:** the first start after another device had logged the account's first workout got three EMPTY rows under the line "stay at 185 lb" (joint 2 of 2 runs, develop 1 of 1; the second start is right). Cause being looked for.
- OK, joint, machine history -> Repeat (`flow.mjs machine`): all 10 sets, saved right.

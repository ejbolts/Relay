# D14. Nothing unchanged is downloaded again, the workouts included

Branch `feature/unchanged-never-again`, worktree `/home/user/wt/unchanged-again`, stacked on #690 (`feature/unchanged-stays-on-phone`, 15a5d03a). No PR opened. Scripts and output: `/tmp/relay-review/build-again/`.

## After the review (`review-unchanged-again.md`), pushed
- **S1 done** (`readWorkoutWindows` in `api.ts`): two pieces at a time, newest first. A failed piece leaves the others asked for; a lost connection, another account or a newer refresh (`wanted`, passed by `App.tsx`) ends the asking. The limit is per refresh: when a newer one starts, at most the older one's two requests are still running.
- Reviewer's measurement repeated on this branch (`s1-pieces.py`, `s1-pieces.log`, load 74-84), longest wait of another member's Home, ms: 5 years 448 and 414 two at a time, 2913 all at once, 370 with one answer (#690); 10 years 577 and 525, 5897, 526. Total time 3063/3084, 3114, 3001 and 6500/6098, 6123, 5564.
- Real app (`limit.mjs`, sample-heavy, looked back 7 times): 8 pieces, at most 2 at once, newest first. The opening asks for the recent window at most, never for older ones: what was looked back to is not remembered between openings.
- Tests first failing with the limit removed: "asks for two pieces at a time", "stops asking for older months once a newer read has begun", "stops asking when the connection is lost". All 26 in `apiConditionalReads.test.ts`, all 22 in `AppOpeningData.test.tsx` and the changed ones in `AppMachinePhotos` and `AppWorkoutRecovery` pass; tsc, ESLint, Prettier clean.
- **Session moved during the read: not repaired, said under Risks.** Asking the neighbours again is not simple: the browser answers an unchanged and a new piece alike, so the app would have to compare every piece with its saved copy, a session can move to any piece and not only a neighbour, and a deleted one looks the same. The next refresh repairs it by itself.
- O1 (old date) added to the PR's risk, O2 (comment in `sharedProfileCache.ts`) corrected.

## Done / left / next commands (24 Dec, evening; first version b57f048e)
- **Done:** built, tested, measured, documented; PR text in `/tmp/relay-review/pr/unchanged-again.md`. No conflict with any open pull request.
- **Left:** a reviewer.
- **To look at it:** `S=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh`; `taskset -c 2,3 $S 8403 /home/user/wt/unchanged-again` (built; later commits changed only tests, docs and notes), then in the scripts folder `node journey.mjs 8403 after`, `node elsewhere.mjs 8403`, `node compat.mjs 8403 new`. One at a time: they use the same sample accounts. For old and new mixed: folders `old-on-new` and `new-on-old` there, served the same way.

## What changed
1. **A weigh-in.** The workout answer carries the account's `revision`, which moves with every save, so the same workouts were a new answer. The web app now asks with `include_revision=false` and gets the workouts alone. It keeps its copy under the revision it read *before* asking, which the answer can only be newer than.
2. **Looking back.** A refresh asks for the pieces the history was loaded in (`loadedHistoryWindows` in `historyWindow.ts`), at the same addresses, so each older piece is "not modified" unless one of its sessions changed. The saved copy stays one whole list.
3. **Own profile.** `api.sharing.profile`, the first unfiltered page of `.workouts` and `.workoutFilters` send the label of the copy on this device, for the member's own id only. A friend's profile is still never kept.

### Why not the three-line fix from the notes (leaving the marker out of the fingerprint)
It works for the browser, but an installed app then keeps the old marker with its copy. In releases up to now `savedStartupData` compares that marker with the one the copies were saved at, so after a weigh-in the app would no longer open from its copies until the next workout. The native app can also take that old marker for the server's (`queries.ts:193`). Asking without the marker changes nothing for either.

## Files
`backend/app/tracker.py`, `tracker_schemas.py`; `frontend/src/api.ts`, `historyWindow.ts`, `App.tsx` (3 lines), `types.ts`; tests; `docs/TECHNICAL-REFERENCE.md`; `mobile/PARITY.md` (gap noted); the "Less mobile data" bullet of #690 extended.

## Results
`journey.mjs` in the browser, `sample-heavy`, KB as gzip sends them (level 6; the notes' 95/293/486 and 44 of 57 were measured differently). Before = #690. One run each, alone; the first three rows came out the same in an earlier run.

| | Before | After |
|---|---|---|
| Opening, nothing changed | 37 (own profile 30) | 7 (own profile 0) |
| Weigh-in, not looked back | 141 (workouts 87) | 41 (workouts 0) |
| Weigh-in after looking back once | 371 (workouts 267) | 90 (workouts 0) |
| Weigh-in after looking back twice | 553 (workouts 443) | 97 (workouts 0) |

- Still sent after a weigh-in, because it changed: check-ins 20, own profile 16 (it shows the weight), the dashboard (35 after one step back, 43 after two).
- **Another device, old month open** (`elsewhere.mjs`, seconds until shown without a reload):

| | #690 | Now | Sent now |
|---|---|---|---|
| Session of 30 September renamed | 18 | 7 | only April to September |
| Moved to 2 October | 23, once | 23, once | both pieces |
| Deleted (run without the move) | not measured | 24 | only April to September |

- **Old and new mixed** (`compat.mjs`, `sample-regular`): 1.4.2's real web app on this server gets its workouts and marker after a weigh-in (543 KB plain, as before) and opens from the device's copies while the server is silent. This app on the server of `relay-base` does the same: 543 KB, no failed request, opens from its copies, same sessions. This app on this server: 0 KB.
- **Backend:** `test_unchanged_answers`, `test_read_cache`, `test_profile_history_cache`, `test_compact_snapshot`, `test_history_windows`, `test_conditional_opening_reads`, `test_training_revision`, `test_train_together`, `test_database_pool`, `test_csv_import_safety`, `test_workout_types`, `test_auth`: all pass. `test_tracker`: only its snapshot test, passes. Ruff passes.
- **Frontend:** API reads, history window, offline, start-up data, `AppOpeningData`, `AppCalendarDays`, `AppStartup`, 16 of `AppWorkoutRecovery`, profiles and release notes pass. `AppTrainTogether`, `SocialScreen`, `WorkoutBrowser` and `SharedProfileFilters` pass with a long time limit; `AppMachinePhotos` passed but for one test over its 5 s limit, which passed alone. ESLint, Prettier, `tsc -b`, build, mobile typecheck and the mobile `workoutHistory` test pass. The other App tests are left to GitHub's checks: at a machine load of 60 they run over their 5 s limit.
- **Mutations:** 2 on the server and 6 in the app all fail their tests. One ("copy under the marker of the answer") survived at first; its test was made stricter.

## What a reviewer should attack
- An edit, a delete and a date moved across pieces on another device while pieces are being read.
- A page left open over a month change (`recentHistoryStart` stays what it was at opening).
- A new app on an older server (the parameter is ignored, the answer still has its `revision`) and an older app on this server.
- Sign-out and account change: own profile copies go with the other copies.

## Known gaps
- One request per six months looked back at each refresh: 20 for ten years, almost all "not modified".
- The dashboard's calendar days still grow with looking back, by about 9 KB per step. Splitting them too would leave the saved dashboard without its older days offline, so it was left.
- The collection (5 KB) and body sizes (1 KB) still come at every opening; not part of the finding.
- The native app does not do this yet (`mobile/PARITY.md`).

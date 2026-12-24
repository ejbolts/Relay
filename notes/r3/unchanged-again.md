# D14. Nothing unchanged is downloaded again, the workouts included

Branch `feature/unchanged-never-again`, worktree `/home/user/wt/unchanged-again`, stacked on #690 (`feature/unchanged-stays-on-phone`, 15a5d03a). No PR opened. Scripts and output: `/tmp/relay-review/build-again/`.

## Done / left / next commands (stopped 17:14 UTC for the usage limit; e20c243c pushed, worktree clean, no servers of mine running)
- **Done:** all three gaps built, tested, documented and pushed. No conflicts in merge-tree with #703, #700, #698, #699, #693 or develop.
- **Left:**
  1. In the browser: an edit made on another device in an old month still arrives. `elsewhere.mjs` never reached the old month (the page button was not found from `#history`), so it proves nothing yet; fix its navigation.
  2. Repeat `journey.mjs` for "weigh-in after step 2" (see "Do not trust").
  3. Related backend tests that name the workout address: `test_history_windows`, `test_conditional_opening_reads`, `test_training_revision`, `test_train_together`, `test_tracker` (`-k snapshot`), `test_auth`, `test_csv_import_safety`, `test_workout_types`, `test_database_pool`. The rest of the frontend App tests (only the ones under "Results" ran). Mobile Jest for the queries (typecheck passed).
  4. An older app (1.4.x) on this server and this app on an older server, in the browser; so far argued from the code and one server test only.
  5. Draft PR text ("merge #690 first").
- **Do not trust:**
  - the "after" line of step 2 (182 KB of workouts): `elsewhere.mjs` added a session dated 2026-09-30 to the same sample account while it ran, which probably explains the one piece that was sent. Not confirmed; repeat it alone.
  - `AppMachinePhotos` "adds exercises with the machine chosen in the picker" ran over its 5 s limit twice under load 55 to 60; it passed with a 60 s limit. Not compared with #690.
- **Next commands:** `S=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh`; `taskset -c 2,3 $S 8403 /home/user/wt/unchanged-again` (already built; the last commits changed only tests and docs; 8402 was in use by a reviewer), then in the scripts folder `node journey.mjs 8403 after`, and only afterwards `node elsewhere.mjs 8403`.

## What changed
1. **A weigh-in.** The workout answer carries the account's `revision`, which moves with every save, so the same workouts were a new answer. The web app now asks with `include_revision=false` and gets the workouts alone. It keeps its copy under the revision it read *before* asking, which the answer can only be newer than.
2. **Looking back.** A refresh asks for the pieces the history was loaded in (`loadedHistoryWindows` in `historyWindow.ts`), at the same addresses, so each older piece is "not modified" unless one of its sessions changed. The saved copy stays one whole list.
3. **Own profile.** `api.sharing.profile`, the first unfiltered page of `.workouts` and `.workoutFilters` send the label of the copy on this device, for the member's own id only. A friend's profile is still never kept.

### Why not the three-line fix from the notes (leaving the marker out of the fingerprint)
It works for the browser, but an installed app then keeps the old marker with its copy. In releases up to now `savedStartupData` compares that marker with the one the copies were saved at, so after a weigh-in the app would no longer open from its copies until the next workout. The native app can also take that old marker for the server's (`queries.ts:193`). Asking without the marker changes nothing for either.

## Files
`backend/app/tracker.py`, `tracker_schemas.py`; `frontend/src/api.ts`, `historyWindow.ts`, `App.tsx` (3 lines), `types.ts`; tests; `docs/TECHNICAL-REFERENCE.md`; `mobile/PARITY.md` (gap noted); the "Less mobile data" bullet of #690 extended.

## Results
`journey.mjs` in the browser, `sample-heavy`, KB as gzip sends them (level 6; the notes' 95/293/486 and 44 of 57 were measured differently). Before = #690.

| | Before | After |
|---|---|---|
| Opening, nothing changed | 37 (own profile 30) | 7 (own profile 0) |
| Weigh-in, not looked back | 141 (workouts 87) | 41 (workouts 0) |
| Weigh-in after looking back once | 371 (workouts 267) | 90 (workouts 0) |
| Weigh-in after looking back twice | 553 (workouts 443) | to be repeated |

- What is still sent after a weigh-in did change: the check-ins (20) and the own profile (16, it shows the body weight). The dashboard is 35 KB after one step back and 43 after two.
- Backend: `test_unchanged_answers.py` passes, including the random test, which now also reads two pieces of workouts; `test_compact_snapshot.py` and `test_read_cache.py` for the matching names only (`-k "snapshot or label or etag or window"`). Ruff passes.
- Frontend: the API reads, history window, offline, start-up, profile and release-notes test files pass; from `AppWorkoutRecovery` only 16 tests (`cross-device|source workout|refresh`); `AppOpeningData`, `AppCalendarDays`, `AppStartup` pass; `AppMachinePhotos` see "Do not trust". ESLint, Prettier, `tsc -b`, build and the mobile typecheck pass.
- Mutations: 2 on the server and 6 in the app all fail their tests. One in the app ("copy under the marker of the answer") survived at first; its test was made stricter.
- An edit in an old month is covered by a server test (only that piece is sent, with the edit) and an App test (the refresh asks for the old pieces), not yet by the browser.

## What a reviewer should attack
- An edit, a delete and a date moved across pieces on another device while pieces are being read.
- A page left open over a month change (`recentHistoryStart` stays what it was at opening).
- A new app on an older server (the parameter is ignored, the answer still has its `revision`) and an older app on this server.
- Sign-out and account change: own profile copies go with the other copies.

## Known gaps
- One request per six months looked back at each refresh: 20 for ten years, almost all "not modified".
- The dashboard's calendar days still grow with looking back, by about 9 KB per step. Splitting them too would leave the saved dashboard without its older days offline, so it was left.
- The native app does not do this yet (`mobile/PARITY.md`).

# PAUSED (usage limit). Read this first

**State:** everything is committed and pushed, `37cf4d62` on `feature/cardio-without-signal`; nothing uncommitted. Servers and test runs stopped.

**Done:** backend, frontend, docs, release bullet, PARITY line. Every case in the table below was run in the app at 390x844.
Results: backend 23 of 23 (`test_cardio_workout_saves`, `test_account_limits`); web 561 of 561 in 41 related files; `tsc`, eslint and ruff clean; mobile typecheck clean; build OK (startup file +0.1 KB, signed-in app +3 KB compressed).

**Not proven yet**
1. The last commit only changes one toast text ("this phone" to "this device") and its test. That test was stopped before it gave a result, and `dist/` may still hold the text from before it.
2. The related backend run (active workouts, client versions, workout types, cardio files; 201 tests) passed, but before the note-length change in `account_limits.py`. Only the 23 tests above ran after it.
3. Mobile Jest: **no result.** The first run was the whole suite by mistake and I stopped it. The 28 related files are listed in `/tmp/relay-review/cardio-offline-mobile-list.log`.
4. "Before" pictures: only `cardio-offline-save-before-390x844.png` exists.
5. "After" pictures: the phone ones of the save miss the toast (it clears after 2.4 s), and the `cardio-home-offline` ones are scrolled to the wrong card. `shots.mjs` is already corrected for both; take them all again after a build.
6. `wrap-check.mjs` for the `cardio`, `sessions` and `home` screens, and widths 320 to 440: not run.
7. Home's cardio distance card and zone goal card while a session waits: covered by unit tests; in the app I only read Home's week line and Training's zone goal.
8. The case table ran before the last two frontend commits (field focus, toast text), which do not touch saving.

**How to go on** (scripts in `/tmp/relay-review/cardio-offline/`)
- `finish.sh`: form test, build, the 28 mobile files, one after another. Logs: `/tmp/relay-review/cardio-offline-{v4,build,mobile2}.log`.
- `up.sh 8349 /home/user/wt/cardio-offline` and `up.sh 8350 /home/user/relay-base` start the servers; pids in `s8349.pid`, `s8350.pid`.
- `mem.sh node shots.mjs 8349 after 360x780 390x844 440x956 390x844:dark 1440x900`, then the same with `8350 before`.
- `refused.mjs`, `accounts.mjs`, `trace5.mjs`, `strength.mjs` with the port repeat the cases. `net.mjs` is the proxy that really cuts the line; the browser's offline switch alone lets a last save out as the page closes.
- Then write the PR text here, the picture list and "what a reviewer should attack".

**Merge conflicts, all "keep both":** `App.tsx` with #699 (`feature/no-false-empty`) and `feature/popups-wait-for-home`; `CardioScreen.tsx` with #698 (`feature/readable-errors-and-colours`). Clean with develop, #680, #682, #688 and bigger-set-rows. The docs conflicts with #693 and popups-wait should be gone since I moved my paragraphs; check again.

---

# A10: Cardio saves without signal

Branch `feature/cardio-without-signal` (worktree `/home/user/wt/cardio-offline`), from `origin/develop` 6b2d36a1, pushed. No PR opened. Version stays 1.5.0.

## What changed
- **The fault, seen on the base.** Without signal the form says "Failed to fetch" and the session is gone once the app is closed. When only the answer is lost, a second tap saves it twice (47 min, 47 min).
- **The fix.** A new session from the cardio form goes into the finished-workout queue before any request. One filled-in form has one id, so a repeat is recognised. No new queue. Rules are in `frontend/src/cardioWorkout.ts` (shared, no browser code).
- **One optional field, `cardio_metrics`** (watts, METs, climb), on an exercise in `POST` and `PUT /api/workouts`. The server uses it only when it first makes that cardio session. An edit, or an older app that leaves it out, keeps the saved numbers. Registered in `FIELDS_ADDED_IN`.
- **Figures at once:** the cardio week, its zone goal, the exercise's page, and Home (week, zone goal, distance card).
- **Numbers the server would refuse** are marked at their field before anything is stored, and the form goes to the first one.

## Two faults found while proving it
- **A saved workout disappeared for about 17 seconds. This is on the base too, for strength workouts** (gone from +6.5 s to +24.6 s after reconnecting). After a lost answer, the refresh was answered from the phone's older copy, which replaced the list. Someone who sees that logs it again. Fixed in `App.tsx` with `keepConfirmedSaves`: an older copy never removes a workout the server has confirmed here, and its figures stay on Home until the server's own dashboard arrives.
- **My own regression, fixed:** the form takes notes of 2,000 characters, an exercise note only 1,000, so a long note would have been refused. A session from the form keeps 2,000 (`check_workout_size`).

## Proven in the running app
The line to the server was cut by a proxy, not only by the browser's offline switch: with the switch alone, a last attempt slipped out as the page closed. The server was asked directly each time. Every session carried minutes, kcal, heart rate, distance, speed, incline, watts, METs, climb and note.

| Case | Sessions on the server |
| --- | --- |
| Saved without signal, closed, opened again, signal back | 0 while cut off, then 1 |
| Answer lost after the server saved it, then closed and opened | 1; week 822 min on the phone and the server throughout |
| Two taps in one frame with a lost answer; two touches 60 ms apart | 1 each |
| The server refuses it (admin's cardio limit, real 422) | 0; Home offers Review, also after a restart; reopened with every number; saved again: 1 |
| Sign out with it waiting | Relay asks, as for a workout; it stays |
| Another account on the same phone | sees nothing, sends nothing; week unchanged |
| The owner signs in again | 1 |
| Edit while it waits | no Edit or Delete until it is sent, as for a waiting workout |
| Home and Training while it waits | 117 to 164 min, 3 to 4 sessions, zone 2 94 to 141 of 150 |


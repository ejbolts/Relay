# A10: Cardio saves without signal

**Done:** the change, both additions, every case in the app, pictures, wrap check, PR text. Branch `feature/cardio-without-signal` (worktree `/home/user/wt/cardio-offline`), from `origin/develop` 6b2d36a1, all pushed at `a54af907` (9 commits), nothing uncommitted. No PR opened. Version stays 1.5.0, no migration. Servers stopped.
**Left:** a reviewer.
**Do not trust:** test failures from this machine while it is full. At load 40 to 80 several tests failed here on develop and on my branch alike; they pass once it is free.
**Next commands**, in `/tmp/relay-review/cardio-offline/`: `up.sh 8349 /home/user/wt/cardio-offline`, then `mem.sh node trace5.mjs 8349` (answer lost), `refused.mjs`, `accounts.mjs`, `drive.mjs`. Stop by the pid in `s8349.pid`. `net.mjs` is the proxy that really cuts the line; the browser's offline switch alone lets a last save out as the page closes.

## PR text (final)

**Title:** Save cardio without signal

### What changed and why
A cardio session logged without signal was lost: the form said "Failed to fetch", and closing the app threw the numbers away. If the server saved it but the answer got lost, a second tap saved it twice.

Now the session is stored on the phone first and sent afterwards.
- It uses the queue finished workouts already have. There is no second queue.
- Each filled-in form has one id, so sending it again never makes a second session, and never undoes a change made on another device since.
- It counts at once: in the cardio week, its zone goal, the exercise's page and on Home.
- Signing out asks first, as for a waiting workout. Another account on the phone neither sees nor sends it.
- If the server refuses it, Home offers **Review**, and it opens with the numbers you logged.
- Numbers the server would refuse are marked at their field before anything is stored. If the minutes are missing, or the phone has no room left, the form goes to the message. Before, it stayed out of sight above the form.

One fault fixed along the way, for strength workouts too: after a lost answer, a workout the server had already saved could vanish from the screen for about 17 seconds. Someone who sees that logs it again.

**API:** `POST` and `PUT /api/workouts` accept one new optional field per exercise, `cardio_metrics` (watts, METs, climb). It is registered in `FIELDS_ADDED_IN`, so an older app cannot wipe the saved numbers. `POST /api/cardio` stays as it is; the native app uses it. No migration.

### How it was verified and how to try it
In the running app with sample data, on a phone-sized screen, with a proxy that really cuts the line. The server was asked after each case. Always exactly one session with all its numbers: saved without signal, closed, opened and reconnected; answer lost; double tap; two accounts; signing out; refused by the server and saved again.

Try it: turn on flight mode, open **Training**, tap **Log cardio**, save. Close the app, open it again, turn flight mode off. The session is there once.

New tests cover the server, the shared rules, the queue and the form.

### Risks
- `App.tsx` keeps a confirmed workout on screen when a refresh is answered from the phone's older copy. That path is shared by all workouts.
- A waiting session has no Edit or Delete until it is sent, as for a waiting workout.
- An older web release that opens a **refused** session for review drops its watts, METs and climb. Sending it is fine.
- Deleting a session on another device while this phone still waits for its answer brings it back when the phone sends it. Workouts do the same today.

### Android and iOS
Suggestion, not tested on Android/iOS: the native app still needs a connection for cardio. The rules are in a shared module (`frontend/src/cardioWorkout.ts`), so its form can use them with the queue it already has.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

---

## Next to #688 (lost answers)
**Both treat a lost answer the same way:** a save has a name, a repeat is recognised by it, it is never applied twice, and it never undoes what another device did since.
| | #688, live workout | This change, finished cardio |
| --- | --- | --- |
| Name | device and number, new for each save | one id per filled-in form |
| Who decides | the server, from the last save of each device | the server, one session per account and id |
| Repeat arrives | not applied, the current version comes back | nothing written, the saved session comes back |
| Changed elsewhere meanwhile | merged, or the app asks | the other device's change stays, no question |

They meet nowhere: a cardio session is sent without a live-workout revision, so it cannot end or change the live workout. `git merge-tree` with #688 at c13d11c0 is clean. I ran a trial merge with a96ffea8 (the two commits after it are a test and docs): type check clean, related backend tests pass, 398 of 400 web tests pass; the other two are explained under "Checks".

## The WAVE5 faults, checked in this change
1. **Several queries:** my change adds no read of a workout and its parts. Merges cleanly with `feature/workout-list-reads-once` (`one_moment`).
2. **Refused after writing:** size, account and cardio limits are checked before the first write; everything else is one commit, so a later refusal leaves nothing.
3. **Another device in between:** new backend test: the session is edited and its watts changed elsewhere, then the phone repeats its save. The answer is the same session and nothing is changed back.
4. **Shared stores:** no new key on the phone. Entries lie in the finished-workout queue and its held copy, so the existing sign-out, other-account and account-deletion rules apply. New account deletion rules of #693 merge cleanly.
5. **The plain case:** new backend test: logging cardio, twice, leaves a live workout and its revision alone. In the app: start, log cardio beside it, discard (gone, also after reopening), start again, log, finish: one workout, 44 to 45.

## Proven in the running app (final build; the server asked directly)
| Case | Sessions on the server |
| --- | --- |
| Saved without signal, closed, opened, signal back | 0 while cut off (proxy, earlier build), then 1 |
| Answer lost after the server saved it, closed, opened | 1; week 70 min on phone and server throughout |
| Two taps in one frame with a lost answer; two touches 60 ms apart | 1 each |
| Server refuses it (real 422 at the admin's cardio limit) | 0; Review, also after a restart, with every number; saved again: 1. Run one commit earlier; the last commit only adds the scroll |
| Sign out while it waits; another account; owner back | asks and keeps it; nothing seen or sent; 1 |
| Edit while it waits | no Edit or Delete until it is sent |
| Figures while it waits | week 70 to 117 min, zone 2 47 to 94 of 150; Home's zone card 282 to 329; distance card 117 to 136.7 km. The same after sending |

## Checks
- **Backend:** all cardio, active-workout, client-version, account-limit, save-session, auto-save and workout-type files pass; ruff clean.
- **Web:** form 30 of 30; 230 of 230 in the last related run; 561 of 561 in 41 files before the last two commits. `tsc`, eslint, build clean.
- **The `scrollIntoView` crash:** the test file now has the stub others use; the app's line is unchanged from develop.
- **Mobile (28 files that use the shared rules):** typecheck clean; **460 of 460 passed on the final commit**, once the machine was free (82 s). At load 40 to 80 an earlier run had 8 failures. `savedWorkouts` (2), `swapMachine` and `home` failed on develop too under that load; `liveMuscleSets`, `loggerTools` (2) and `settings` passed on my branch when given more time.
  - Worth a fix on develop: the stand-in for the toast in `swapMachine.test.tsx` has no `toastShowing`, which a timer asks for when the test runs slowly. The same kind of race as `scrollIntoView`.
- **Trial merge, web:** "asks every time, from every type to every other" ran into its 30 s limit and passes with more time. `AppWorkoutRecovery` "refreshes from the revision the save reported" allows one second and failed at the highest load, on my branch alone too; it then passed on my branch and on the base, 2 of 2 each, in the same time.
- **Wrap check, 320 to 440 in steps of 10:** cardio and sessions (edge, regular), home (edge, regular, heavy). Nothing from this change. New entries are longer values in the sample data on lines I did not touch, for example "Cardio" and "Lower" cut in Home's week at 320. All field errors at once fit at every width.

## What a reviewer should attack
1. `App.tsx`, refresh after a lost answer (`keepConfirmedSaves`, `confirmedSavesRef`, `savedPreviews`): it affects every workout. Try delete and edit right after a save, with signal coming and going.
2. `account_limits.py`: a payload whose only exercise has `cardio_metrics` may have a 2,000-character note instead of 1,000.
3. `tracker.py` `sync_workout_cardio_sessions`: metrics are read only when the cardio session is first made.
4. A refused session reopened in the logger keeps watts, METs and climb but does not show them.
5. A session deleted on another device can stay in Home's distance card for a few seconds after opening (seen 6 to 10 s on the full machine), until the server's lists arrive.

## Not proven
- No real iPhone or Android phone; Chromium at phone sizes only.
- `sample-new` on Home and `sample-heavy` on the other screens in the wrap check.

## Merge order
Clean with develop, #688, #693, #680, #682, bigger-set-rows and `feature/workout-list-reads-once`. Conflicts, keep both sides: `App.tsx` with #699 and `feature/popups-wait-for-home`; `CardioScreen.tsx` with #698 (keep `metricErrors`, `errorRef` and `showProblem` next to its `actionError`, `loadError`, `retrying`).

## Best pictures (`/tmp/relay-review/media/cardio-offline/`)
Same names with `before` and `after`, at 360x780, 390x844, 440x956, dark 390x844 and 1440x900:
1. `cardio-offline-save-*`: "Failed to fetch" / saved on this device, week counted
2. `cardio-home-offline-*`: Home without / with the session (the toast was kept up longer for the picture)
3. `cardio-form-no-minutes-{before,after}-390x844`: message out of sight / in view
After only: `cardio-form-error-*`, `cardio-home-cards-waiting-after-390x844`, `cardio-refused-home-after-390x844`, `cardio-refused-review-after-390x844`.

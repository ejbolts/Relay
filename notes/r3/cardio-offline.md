# A10: Cardio saves without signal

**Done (22:40 UTC):** every point of the review, with #698 and #699 merged in. All pushed at `6b71cb4d`, nothing uncommitted, servers stopped.
**Checks on 6b71cb4d:**
- **Server:** 398 related tests in 33 files, all pass.
- **Web:** 61 related files, 804 of 805; `AppExerciseSwap` hit its own 30 s limit at load 60 and passes alone (13 of 13). Type check, eslint and build clean at `116d056a`; the two commits after it only move text in the docs.
- **Native:** type check clean. 28 files, 456 of 460 in the full run at load 17; the four (`savedWorkouts` 2, `swapMachine`, `home`) have failed on develop too when the machine was busy, and their three files pass on a second run at load 5 (87 of 87).
- **Wrap check** (cardio and sessions, edge and regular, 320 to 440): the tool finds 0 new. My stricter `cmp.py` lists two for "1,469 min" of `sample-edge` in the calories view; the same total wraps the same way on develop under "longest range" (320 to 344), and the baseline never opened the calories view with that account. Not reached: a day with two workouts (`sample-regular` has none).
- **Pictures:** the "after" ones are new, from this build, at 360x780, 390x844, 440x956 and dark 390x844. Not remade: 1440x900, `cardio-refused-*`, `cardio-home-cards-waiting`, `cardio-form-all-errors`; the PR text does not use them.
- **Merges (22:38 UTC):** develop and the 44 PRs in my list (`open-prs.tsv`) clean. Conflicts with three branches without a PR: `feature/popups-wait-for-home` (note below), `feature/one-number-one-meaning` (conflicts with #699 itself) and, new, `feature/missed-day-plan` (`docs/RELEASE-NOTES.md`, `frontend/release.json`).
**Left:** the second look.
**To run it:** `/tmp/relay-review/cardio-offline/up.sh 8349 /home/user/wt/cardio-offline`, then `mem.sh node vanish.mjs 8349` (both ways a session could vanish) and `vanish-c.mjs` (deleted). Stop by the pid in `s8349.pid`.

Branch `feature/cardio-without-signal` (worktree `/home/user/wt/cardio-offline`), from `origin/develop` 6b2d36a1, with #698 (c9accebd) and #699 (ac184235, contains #680) merged in. PR text: `/tmp/relay-review/pr/cardio-offline.md`. Version stays 1.5.0, no migration. No PR opened.

## The review's points (a54af907), point by point
| Point | What was done |
| --- | --- |
| Must-fix: distance no longer rounded, First Half Marathon goes at the next deploy | `5ddcb912`. The whole block for one set is gone, not only the distance: climb awards are estimated from incline, distance and speed, so those must be rounded too. Two tests start from what develop stored, go through the release start and an edit; both fail on the old code. |
| The same kind of fault elsewhere | `awards.py`, `gen.py`, `compare.sh`, `recount.sh`: develop's server and mine on the same data, all 17 sample accounts plus 157 made-up sessions around 5, 10, 21.1, 42.2, 50 and 100 km with up to four decimals. After a release start all 92 awards, their dates, pins, progress and every cardio row are equal. Logged through the new form route instead of the old one: equal too, apart from the random workout ids. The same script on a54af907 finds the fault (four accounts, one badge date moved). |
| Should-fix: a confirmed session vanishes | `116d056a`. Each confirmed save is noted (`confirmedSaves.ts`, `useConfirmedSaves.ts`), on screen and as one encrypted copy on the phone, until the server's own list and dashboard have it. Only a refresh that began after the save can end the note, so an older answer still on its way cannot. |
| A test that guards `keepConfirmedSaves` | `AppConfirmedSaves.test.tsx`, three cases; all three fail when the function gives the list back unchanged. |
| Watts, METs and climb leave the row | Copied from what was sent, kept through the server's list until the cardio sessions are read again. Seen in the app: "183 W avg · 96.5 m elevation · 7.4 MET avg", also without signal. |
| Waiting row had more decimals than the saved one | Rounded as the server does. |
| #698 | `07cfbe3d`. Its `{problem}` with `ref={errorRef}` on the `<p>`. Its test uses `onSaveSession`. One thing changed: its early return for "the overview could not be loaded" would have replaced the open form with the error, so without signal nobody could log. The form now stays (new test). |
| #699 | `9ee24654`. One `show()` ends the confirmed saves' own figures and marks the read. `madeFromAnswer` is no longer needed: the note, not the mark on a copy, now decides. |
| Optional: a deleted workout shows again while lists are slow | Not changed; the same on develop. With no signal after the delete it stays away (tested, and seen in the app). |

## For A11 (`feature/popups-wait-for-home`, a18ef6d7)
Merging it after this branch conflicts in `App.tsx` at two places only:
1. **Share card and rest alerts:** keep both lines: this branch's `{cardioShare && <WorkoutShareCard {...cardioShare} onClose={() => setCardioShare(null)} />}` and A11's `{turn === 'rest-alerts' && <RestAlertReminder onClose={closeRestAlertReminder} />}`. The old line with `restAlertReminderOpen` goes.
2. **Weekly review:** take A11's `enabled={turn === 'weekly-review'}`, and put `homeConfirmed && homeKnown` (from #699) into the condition that gives the review its turn. Otherwise it can open on figures that are not there yet. This one is between A11 and #699, not mine.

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
4. **Shared stores:** waiting sessions lie in the finished-workout queue and its held copy, so the existing sign-out, other-account and account-deletion rules apply. One new key, `confirmed-saves-v1`, lies in the encrypted store of saved copies: it is bound to its account and goes whenever that store is cleared (tested). #693 clears that store in the same places.
5. **The plain case:** new backend test: logging cardio, twice, leaves a live workout and its revision alone. In the app: start, log cardio beside it, discard (gone, also after reopening), start again, log, finish: one workout, 44 to 45.

## Proven in the running app (final build; the server asked directly)
| Case | Sessions on the server |
| --- | --- |
| Saved without signal, closed, opened, signal back | 0 while cut off (proxy, earlier build), then 1 |
| Answer lost after the server saved it, closed, opened | 1; week 70 min on phone and server throughout |
| Two taps in one frame with a lost answer; two touches 60 ms apart | 1 each |
| Server refuses it (real 422 at the admin's cardio limit) | 0; Review, also after a restart, with every number; saved again: 1. Run one commit earlier; the last commit only adds the scroll |
| Sign out while it waits; another account; owner back | asks and keeps it; nothing seen or sent; 1 |
| **New:** opened while it waits, lists held back 20 s | 1; one card in Sessions and 70 min in the week from the first look to the last |
| **New:** answer arrives, signal goes, closed, opened without signal | 1; card, week (117 min), Home (2 cardio) and the row with watts, climb and METs all there; the same with signal back |
| **New:** deleted right after the answer, opened without signal | 0; stays away. While the lists were still slow the deleted card showed again, as on develop |
| Edit while it waits | no Edit or Delete until it is sent |
| Figures while it waits | week 70 to 117 min, zone 2 47 to 94 of 150; Home's zone card 282 to 329; distance card 117 to 136.7 km. The same after sending |

## Checks (those below were made on a54af907, before the review's points)
- **Backend:** all cardio, active-workout, client-version, account-limit, save-session, auto-save and workout-type files pass; ruff clean.
- **Web:** form 30 of 30; 230 of 230 in the last related run; 561 of 561 in 41 files before the last two commits. `tsc`, eslint, build clean.
- **The `scrollIntoView` crash:** the test file now has the stub others use; the app's line is unchanged from develop.
- **Mobile (28 files that use the shared rules):** typecheck clean; **460 of 460 passed on a54af907**, once the machine was free (82 s). At load 40 to 80 an earlier run had 8 failures. `savedWorkouts` (2), `swapMachine` and `home` failed on develop too under that load; `liveMuscleSets`, `loggerTools` (2) and `settings` passed on my branch when given more time.
  - Worth a fix on develop: the stand-in for the toast in `swapMachine.test.tsx` has no `toastShowing`, which a timer asks for when the test runs slowly. The same kind of race as `scrollIntoView`.
- **Trial merge, web:** "asks every time, from every type to every other" ran into its 30 s limit and passes with more time. `AppWorkoutRecovery` "refreshes from the revision the save reported" allows one second and failed at the highest load, on my branch alone too; it then passed on my branch and on the base, 2 of 2 each, in the same time.
- **Wrap check, 320 to 440 in steps of 10:** cardio and sessions (edge, regular), home (edge, regular, heavy). Nothing from this change. New entries are longer values in the sample data on lines I did not touch, for example "Cardio" and "Lower" cut in Home's week at 320. All field errors at once fit at every width.

## What a reviewer should attack
1. `useConfirmedSaves` and its four uses in `App.tsx`: it affects every workout. Try edit right after a save, two phones, and two sessions waiting when only the first gets through.
2. `account_limits.py`: a payload whose only exercise has `cardio_metrics` may have a 2,000-character note instead of 1,000.
3. `tracker.py` `sync_workout_cardio_sessions`: metrics are read only when the cardio session is first made.
4. A refused session reopened in the logger keeps watts, METs and climb but does not show them.
5. A session deleted on another device can stay in Home's distance card for a few seconds after opening (seen 6 to 10 s on the full machine), until the server's lists arrive.

## Not proven
- No real iPhone or Android phone; Chromium at phone sizes only.
- `sample-new` on Home and `sample-heavy` on the other screens in the wrap check.

## Merge order
#698, #680, #699, then this. `merges.sh` tried all 44 open PRs, develop and seven branches without a PR: every open PR is clean. Conflicts: A11 as above, and `feature/one-number-one-meaning` (afb35e11), which conflicts with #699 itself in the same files.

## Best pictures (`/tmp/relay-review/media/cardio-offline/`)
Same names with `before` and `after`, at 360x780, 390x844, 440x956, dark 390x844 and 1440x900:
1. `cardio-offline-save-*`: "Failed to fetch" / saved on this device, week counted
2. `cardio-home-offline-*`: Home without / with the session (the toast was kept up longer for the picture)
3. `cardio-form-no-minutes-{before,after}-390x844`: message out of sight / in view
After only: `cardio-form-error-*`, `cardio-home-cards-waiting-after-390x844`, `cardio-refused-home-after-390x844`, `cardio-refused-review-after-390x844`.

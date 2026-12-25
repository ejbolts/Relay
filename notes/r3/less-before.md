# D22. All changes together open as fast as before

## Done / left / next commands (25 Dec, 03:20 UTC; head 3308d2e8, pushed, nothing uncommitted)
Scripts, logs: `S=/tmp/claude-0/s/417721185367/scratchpad/less-before`. Pictures: `/tmp/relay-review/media/less-before/`. PR text: `/tmp/relay-review/pr/less-before.md`. Worktree `/home/user/wt/less-before`, from `origin/develop` 6b2d36a1; its `dist` is built from 3308d2e8.

**Done and proven**
- Part 1 built. Part 2 is the list below; no other branch was changed.
- Bytes: `node $S/before.mjs`, and the built `dist` of both sides (table below).
- tsc 0, eslint 0, prettier (`$S/check.sh`); build (`$S/dist.sh`).
- Web tests (`$S/test-*.log`), all passing in their last run. Two tests of `AppLaunchPrompts` failed in the first run at load 50 (one on the 5 s limit) and passed alone afterwards.
- Red before: with `release.json` imported whole again, "keeps the text of the notes out of what loads before Home" fails on its text check (`$S/test-red.log`; run in a copy with all pull requests merged).
- Native app: typecheck 0 and `review.test.tsx` 19 of 19. No `mobile/` file changed.
- Browser (`$S/walk.mjs`, `walk-after.log`, `walk-base.log`): What's new once, whole, not again after a reload, and offline; version 1.5.0 with every request; the inbox opens before its rows when their file is held back; photo zoom; small charts. Trend chart on Body: seen on the first commit (75101401); the second changes only the notifications.
- `merge-order.py --only none --pairs feature/less-before-home`: no conflict (up to #732).

**Left**
1. `heavy.sh $S/final-walk.sh` (port 8398, starts and stops its own server, result in `$S/notes.log`): What's new opened from the bell in the browser and where the focus goes (so far only tested in `FollowNotifications.test.tsx`), the trend chart on the last commit, pictures at 360 light and 440 dark. It waited 20 minutes for a place and never ran.
2. `heavy.sh $S/timing.sh` when the machine is quiet: first and return visit on 4G. The return visit on 4G has no number yet; the first visit on 4G is unclear (see the table).
3. Not run: the tests of `ProgressScreen`, `BodyCompositionScreen` and `SharedProfiles`, where only the import of the trend chart changed.

No release-note bullet: "Faster opening" already says it.

**For the lead**
- With #681 and #732 both merged, `tsc` fails in `useToastOnClose.test.tsx` line 38: it passes `more`, which #681 has since removed. Neither branch shows it alone.
- Under load What's new or the weekly review can open over an inbox that is already open, about 4 s after the start. Develop does it too. Likely cause, not proven: `APP_NOTICES_WAIT_MS` (4 s) runs out before the account's notices arrive.
- My first timing run used port 8397 while the cardio-editor server was on it (about 02:36 to 02:40). It got my failed sign-ins and answered 429, so sign-ins there may have been refused in those minutes. That server ended with the restart at 02:41. I use 8398 only now.

## Part 1: bytes before Home (brotli, the built files)
| | develop | this branch |
|---|---|---|
| The page with its styles | 41,058 | 38,060 |
| First script | 113,795 | 110,631 |
| Home's script | 102,840 | 94,351 |
| Shared script (photos) | 14,898 | 13,082 |
| **Together** | **272,591** | **256,124** (-16,467, 6%) |

Four files before and after. All pull requests together: 293,215 without this branch (up to #730); with it 274,928 (up to #730) and 276,311 (up to #732). Today's develop built the same way: 272,380. So with this branch alone everything together is 3.9 KB above today, inside the 5 KB of "Done when"; the list below should take it under (estimated, not built).

What moved, by minified size: the text of What's new 9.8 KB (8.6 KB more with all pull requests), rows of the inbox with their page buttons, the full trend chart, photo zoom, the form after a password reset, and the page's copy of the styles only those use.

Timings (`measure/web/open.mjs` through the timing lane, median of 3 or 2, taking turns; KB as sent):
| | develop | this branch |
|---|---|---|
| First visit, `poor`, load about 50 | 7,127 ms, 281 KB, 15 requests | 6,795 ms, 265 KB, 15 requests |
| First visit, `poor`, load about 20 | 7,402 ms | 6,972 ms |
| First visit, `4g`, load 50 / 20 | 1,260 / 1,656 ms | 1,458 / 1,656 ms |
| Return, `poor`, load 50 / 20 | 276 / 659 ms | 276 / 470 ms |
| Return, `4g` | not measured | not measured |

The gain on `poor` is 0.33 and 0.43 s. On `4g` the first round is 0.2 s slower with this branch, the second equal; single runs spread from 1.2 to 2.3 s, so it proves neither.

The layout shift the tool reports (0 to 0.14) appears on both sides at random.

## Part 2: what the open pull requests could load later
Minified bytes in the merged copy; a third of that arrives compressed. "Leaves" was worked out by cutting the import and following all others, so a file that something else still brings in is not counted.

| PR | What arrives too early | How |
|---|---|---|
| **#719** (#731 contains it) | `workoutFinish.ts` 5,235: `workoutDraft.ts` line 4 imports only `finishedSet` | Move `finishedSet` (10 lines) to a small file of its own; the three functions it uses are in files Home has anyway. `workoutFinish.ts` keeps exporting it for the native app |
| **#731** | `activeWorkoutSyncDiff.ts` 5,891: `useWorkoutSyncQuestion.ts` line 2 imports only `savedWorkoutOf` | Move `savedWorkoutOf` (9 lines) into `useWorkoutSyncQuestion.ts` or `workoutDraft.ts`; the dialog imports it from there |
| **#727** | `cardioForm.ts` 1,975: `cardioWorkout.ts` line 1 | Move `cardioFormProblem` and the check of the metrics (lines 24-45) to a file only `CardioScreen.tsx` imports; that screen loads later anyway. With `finishedCardioSession` moved too, the screen builds the finished session and `queueCardio` only stores it: about 1.5 KB more. No `import()` in the save itself, so a session is still stored on the tap, also offline. What Home reads (`cardioSessionsOf`, `cardioNotIn`, the two `...SentCardioMetrics`) stays |
| **#713** (#716, #720, #728 contain it) | `editAwardLoss.ts` 1,739 and `borderImpact.ts` 438; also `WorkoutConflictDialog.tsx` 1,120, already in develop | Keep only the class `WorkoutEditKeptOpen` in a file of its own (App.tsx line 183 needs nothing else); `saveEdit` loads the rules with `import()` when an edit is saved; the conflict dialog through `lazyScreens.tsx`, as `BorderLossDialog` is |
| **#717** (#726, #727 contain it) | `weighInCheck.ts` 1,456 and `WeighInQuestionDialog.tsx` 1,116 | `WeighInQuestionDialog` through `lazyScreens.tsx` with `soon: true`; the clear case. The rule itself must answer inside the tap on Save, so load it with `soon: true` too or leave it |
| **#693** | `liveRestTimer.ts` 1,166: `sessionCleanup.ts` line 29 imports only `writeStoredRestTimer` to clear it | Remove the key directly there (`storage.removeItem(LIVE_REST_TIMER_KEY)`), the key in a file Home already has |
| **#688** (#693, #719, #731 contain it) | `workoutSupersets.ts` 1,426 | Only `dissolveLoneSupersets` (12 lines) is needed, by `trainTogether.ts` line 4 and `workoutMovements.ts`: put it in `workoutMovements.ts`. Works only together with #719's line. The rest of the growth (`activeWorkoutSynchronizer.ts` 1,446, `unansweredDraftSaves.ts` 434-660) keeps workouts safe from the first second: leave it |
| **#681** | `profileUnlocks.ts` 1,399: App.tsx line 192 imports only `moreRewardsLabel` | Move that one function to the file that counts the rewards left over, or write the message where the celebrations load. The native app imports it from `profileUnlocks.ts`: keep a re-export there |
| **#699** (#726, #727 contain it) | `CardioWeekStripCard.tsx` 1,551 as a placeholder in `lazyScreens.tsx` | Home shows it, so a later load would move the page: leave it |
| **#724** | `plannedDay.ts` 955, `workoutResume.ts` 1,212 | The calendar on Home and the running clock use both: leave them. `CalendarCreateWorkoutDialog.tsx` 550 could go through `lazyScreens.tsx` |
| **#705**, **#709** | `profileBorderShapes.tsx` 1,827 | Borders around photos on Home would appear late: leave it |
| **#720**, **#728** | `relativeStrength.ts` 879 through `trainingSummary.ts` line 1 (`loadKind`) | Home's figures use it: leave it |
| **#680** (600), **#685** (`overlayBack.ts` 1,593), **#703** (spread) | small, or needed for Back from the first tap | Leave them |

**All the moves above together: 21.5 KB minified, about 6 to 7 KB compressed**, on top of this branch. Biggest first: #731, #719, #727, #713, #717. The first two are a few moved lines each and bring half of it.

Growth without a single cause: `App.tsx` 4.1 KB and `TodayScreen.tsx` 1.8 KB over about 15 pull requests.

## Looked at and left out
- Rules with `:is()`/`:has()` out of the page's styles: 0.8 to 1.3 KB; a test keeps them on purpose.
- The styles of all borders in the page (8.3 KB minified): kept by a pattern in `ProfileAvatar.tsx` that #706 removes.
- Border shapes (9.2 KB minified) and the tips on Home: would appear late.

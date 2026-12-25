# D22 part 2. All changes together open as fast as before

## Done / left / next commands (25 Dec, 07:25 UTC)
Branch `feature/less-before-home-2`, pushed, head 9c21bf21. Worktree `/home/user/wt/less-before-2`. PR text: `/tmp/relay-review/pr/less-before-2.md`. Scripts and logs: `L=/tmp/claude-0/s/417721185367/scratchpad/lb2`. Scratch worktree `/home/user/wt/lb2-all` (branch `tmp/lb2-all`, never push).

It is made from #740 with #731 (holds #719, #688), #734 (holds #681, #686, #682, #699, #680, #732, #692), #739 (holds #727, #726, #679, #698, #699, #717) and #687 merged in, because those hold lines I change. **It merges after them.** No other branch was changed, no `mobile/` file, `git config` untouched.

**Done**: 16 large files no longer load before Home, and four more that only they needed. No new `import()`.
**Left**: nothing that blocks a review. Room for later is at the bottom.

## Bytes before Home (brotli)
| | develop | combined 99cf7a05 | with this branch |
| --- | --- | --- | --- |
| page | 41,031 | 41,387 | 38,457 |
| index | 113,764 | 119,204 | 116,465 |
| App | 102,727 | 113,417 | 101,172 |
| ProfileAvatar | 14,858 | 14,190 | 14,166 |
| together | 272,380 | 288,198 | **270,260** |

- Builds with source maps, map line removed: 213 bytes under the numbers of the task (272,591 and 288,411).
- Branch alone: 263,976; the merges it holds without my commits: 282,126.
- Combined 9b61a635 plus finish-says-what-you-did, back-one-place, ticking-one-exercise, editing-cardio-shows-cardio: 291,059 without mine, **272,972** with it. That is 592 bytes over develop. The rest is new code of theirs that Home needs: `appHistory.ts` (Back, 2.8 KB minified), `App.tsx` (+2.6 KB), the discard question.
- finish-says-what-you-did conflicts with the combined tree in `docs/TECHNICAL-REFERENCE.md` and editing-cardio in the release notes files, with or without mine.

## What moved (small file <- large file)
`savedWorkoutOf` into `workoutDraft.ts` <- activeWorkoutSyncDiff (also takes exerciseMachines, machineWeights, machineWeightsForm, machineHistory out); `finishedSet` <- workoutFinish; `heightAnimation` <- motionHooks; `RestOvertime.tsx` <- WorkoutRestTimer; `exerciseSetCredits` <- splitTargets; `cardioFormCheck` (loaded with the form) <- cardioWorkout, so cardioForm is out; `loneSupersets` <- workoutSupersets; `moreRewardsLabel` <- profileUnlocks; `socialReadAhead` <- timeline and friendConnections; `authErrorText` <- authRules; `authErrorMessage` <- authForm; `cardioDistance` <- cardioTrend; `partnerStart` <- trainTogetherView; `nextBlock` <- trainingBlockForm; `trainedWeeks` <- trainingBlockSuggestion; `adminUserRowId` into AdminScreen <- adminAccountFocus.

React keys with `-` before a value (`release-${id}`) made `homeStyles.ts` keep all `.release-*`, `.weekly-*` and comment rules in the page. They have a colon now.

These names are no longer exported by the large file, because only web files used them; no open branch uses them in a new place: `RestOvertime` and `RingingBell` (WorkoutRestTimer), `adminUserRowId` (adminAccountFocus), `cardioFormProblem`, `CARDIO_NOTES_MAX`, `cardioFormMetricErrors` (cardioWorkout), `readFriendConnectionsAhead` (friendConnections), `readTimelineAhead` (timeline).

## Times (load average about 20, order changing, median ms)
| First visit until Home | develop | before | after | after - before (95%) |
| --- | --- | --- | --- | --- |
| poor, 12 each | 8,034 | 8,300 | 8,042 | -258 (-488 to +181) |
| 4g, 24 each | 2,556 | 2,718 | 2,572 | -146 (-448 to +210) |

Neither is clear of the noise.

Tap the moment Home is there, poor, from opening until shown: Social 10 each 19,682 / 19,523; Training 3 each 20,136 / 19,136; Start and logger 3 each 18,282 / 17,859; bell 3 each 9,432 / 8,534. The first three rounds of Social had it 0.5 to 2.1 s slower; seven more rounds and the request traces did not confirm it.

## Checks
- `$L/conf.sh`: no conflict with any branch in `open-refs.txt`, the four coming ones, 99cf7a05 or 9b61a635.
On 9c21bf21: tsc 0, native typecheck 0, eslint 0, prettier 0, build. Combined tree (99cf7a05, and 9b61a635 with the four coming ones): tsc 0, `openingDownload.test.ts` passes. No import cycles.
- Red before green: with two old imports and one `release-` key back, 4 of the 25 tests in `openingDownload.test.ts` fail.
- Web, 1,679 related tests in 128 files. Four hit their own limits at load 10 to 30: `AppExerciseSwap` "asks every time" (30 s), `WorkoutReactionControl` "glides the real layout box", `WorkoutReactionPeople` "keeps reacting separate", `FriendsActivity` "opens comments without the reaction picker" (each waits 1 s for a lazy file). All four fail the same way without my commits. With longer limits in a copy of the head: 68 of 68 in the four files. **CI has to confirm them on a quiet machine.**
- Native, 734 related tests in 47 files: all passed at 06:12. Later full runs on the head had 2 and 3 failures at load 20 to 29, all in `swapMachine.test.tsx` ("the logger swaps onto the machine", `toastShowing` missing in its mock) and `savedWorkouts.test.tsx` ("Resume reopens", "a resumed save refused"). Both files pass on the head at load 10 to 14. Without my commits the first two also fail at load 20; the third was not seen failing in the three runs without them.
- Tour of the whole app (sample-regular, 191 states), before against after: same text, place, size, colour and font, except a toast's timing, a tip dot and the free disk space. 6 steps not reached on either. With late files (1.5 s): 79 states, no script errors, the same 2 steps not reached.
- `cases.mjs`: wrong password, no connection, cardio 0 minutes and saved, rest that ran out in the tab bar, the two-device question, and offline after one visit (tabs, a finished workout, a cardio session). Same results before and after.
- **Not explained:** in the very first offline run Home's text was empty once after the reload (load about 25). 21 more offline reloads with my commits and 27 without: never again, same times (`$L/offhome.log`, `$L/offhome2.log`).

## Left out
- Conflict with open branches: tip parts of `Tips.tsx` (back-closes-menus, menus-look-alike, back-one-place); partner's workout in `trainTogether.ts` (about 3.5 KB minified); `relativeStrength.ts` (2.3 KB minified, seven branches); `plannedDay.ts` (2 KB minified); workoutSets and repProgression (five branches each); small ones: `writeStoredRestTimer` (#693), `isRepRange` (#720, #728), the settings context (back-one-place), `WorkoutConflictDialog` through lazyScreens (#713). Together about 3 to 4 KB compressed (estimate).
- Would need an `import()` on the way to a save or right after a tap: `editAwardLoss`, the weigh-in question, `CalendarCreateWorkoutDialog`, `TrainingBlockSummaryDialog`, `HomeInsightCards`, `profileBorderShapes`; `finishedCardioSession` and `queueCardioSession` must work offline.

# Re-check of the fix for #722 (09cd686b on a8f63bca), 25 Dec, fresh eyes
Worktrees (detached): /home/user/wt/rc722 (fix), /home/user/wt/rc722-old (#722). Ports 8545 (fix), 8546 (old). Scripts: /tmp/relay-review/recheck-722/
## Log
- 09:16 read finding, patch, fix. Fix = module counters `workoutReadsBegun`/`savedWorkoutRead`, number taken when the read BEGINS (before `/workouts/revision` is answered).
- Suspicion 1: number is taken before the revision is known, so begin order is not revision order for a read without a known revision (WorkoutBrowser.tsx:93).
- 09:20 red/green: review's test fails on #722 (expected [] to equal [saved]), passes on the fix. The fix's 4 tests on old code: 3 fail for the right reason, the 4th ("still saves an older read") passes on both, as meant. 30/30 on the fix.
- 09:21 random test written: /tmp/relay-review/recheck-722/recheck722.test.ts (pretend server, revisions rising, answers in any order, some failing, some unchanged, 4 s, sign-out/other account). First 400 runs: old 13 with saved workouts going back, fix 1 (begin order is not revision order).
- 09:22 brothers proved in a unit test (recheck-722/zzBrothers722.test.ts): dashboard, exercises, records, split, routines, home layout, timeline, friend feed, friends, app notices all go back to the old copy when an older answer comes last (api.ts:426-427, same on develop). Next read asks with the old label, so it is a full download, then right again.
- Weigh-ins the other way round (bodyMeasurementStore.ts:176-198): two reads under way, older answers first -> newer answer is thrown away.

# Re-check of the fix for #722 (09cd686b on a8f63bca), 25 Dec, fresh eyes
Worktrees (detached): /home/user/wt/rc722 (fix), /home/user/wt/rc722-old (#722). Ports 8545 (fix), 8546 (old). Scripts: /tmp/relay-review/recheck-722/
## Verdict: still needed (one small thing). The finding itself is fixed.
**1. should-fix, api.ts:641** The read's number is taken before `/workouts/revision` has answered. WorkoutBrowser.tsx:93 (going back past the loaded
workouts) is the one screen that asks without a known revision. Steps: (a) it starts, revision answer slow; (b) App refreshes at revision two, its
answer is worked out and slow; (c) another save, three; (d) the whole history arrives and is saved at three; (e) the answer of (b) arrives, has the
higher number and overwrites it with two. Same on #722. Also new with the fix: when that whole history ends at the SAME revision as the quicker
refresh, it is no longer saved (it was on #722), so older sessions are missing without signal.
Cure tried: take the number after the revision is known: /tmp/relay-review/recheck-722/number-after-revision.patch. Tests for both:
/tmp/relay-review/recheck-722/zzHole722.test.ts (fix 2 red, with the patch 2 green, the 30 tests of the file stay green).
The same line is in origin/feature/save-shows-at-once, api.ts:699.
**2. Brothers** (all on develop too, not caused by #722)
| Where | Real? |
| --- | --- |
| api.ts:426-427 `readSaved`: every saved read: dashboard :1517, exercises :1368, records :1685, split :1526, routines :1544, home layout :1735, timeline :1215, friend feed :1202, friends :1190, notices :1518 | Yes: unit test for these ten; running app for the dashboard (Home's saved week 11 -> 10 while the list was right). Right again at the next read online, which is then a full download. |
| api.ts:691 / :1207 friend feed in memory | Yes by reading only |
| bodyMeasurementStore.ts:184 + :196 | Yes, the other way round: two reads under way, the older answers first, the newer answer is thrown away (server sent 2 rows, 1 kept). Still so with the guard in save-shows-at-once. |
| offlineStore.ts:283 `writeOffline` | Two writes of one key at once: the first one ended up stored in 6 of 60 tries (large first, small second). The workout list is safe (its `isCurrent`), readSaved is not. |
| Two tabs | The numbers live in one tab; by reading, another tab can still write an older list. Optional. |
| confirmedSaves (#727, #733, #739, #741, #742), collectionStore | No: writes run one after another. #743 to #745 not looked at. |
save-shows-at-once (000faf7e) already adds `askedAt` to readSaved's writes; I did not test that branch as a whole.
**3. Counts** Random test, server works in the order asked, only answers late: saved list older by label and content: #722 160 of 3,600 runs, fix 3 of 5,200
(those three orders repeated 15 times each: 25 of 45), with the patch 0 of 5,200 (0 of 45). Server in any order, 3,000 runs each: 159 / 3 / 7 (the 7 need the server to
overtake itself). Another account's data 0, screen backwards 0 everywhere. With the patch the label alone goes back a little more often (51 against 26 runs), content not.
**Not tested:** real iOS/Android, two tabs, a full disk, point 1 in the running app (client test only), the whole suites, typecheck and lint of the patch.

## Log
- 09:16 read finding, patch, fix. Fix = module counters `workoutReadsBegun`/`savedWorkoutRead`, number taken when the read BEGINS (before `/workouts/revision` is answered).
- Suspicion 1: number is taken before the revision is known, so begin order is not revision order for a read without a known revision (WorkoutBrowser.tsx:93).
- 09:20 red/green: review's test fails on #722 (expected [] to equal [saved]), passes on the fix. The fix's 4 tests on old code: 3 fail for the right reason, the 4th ("still saves an older read") passes on both, as meant. 30/30 on the fix.
- 09:21 random test written: /tmp/relay-review/recheck-722/recheck722.test.ts (pretend server, revisions rising, answers in any order, some failing, some unchanged, 4 s, sign-out/other account). First 400 runs: old 13 with saved workouts going back, fix 1 (begin order is not revision order).
- 09:22 brothers proved in a unit test (recheck-722/zzBrothers722.test.ts): dashboard, exercises, records, split, routines, home layout, timeline, friend feed, friends, app notices all go back to the old copy when an older answer comes last (api.ts:426-427, same on develop). Next read asks with the old label, so it is a full download, then right again.
- Weigh-ins the other way round (bodyMeasurementStore.ts:176-198): two reads under way, older answers first -> newer answer is thrown away.
- 09:26 HOLE proved (recheck-722/zzHole722.test.ts, red on #722 AND on the fix, green when the number is taken after the revision is known): WorkoutBrowser.tsx:93 asks for the whole history without a revision; its number (api.ts:641) is taken before `/workouts/revision` answers. App refresh at 'two' begins later, answer slow; third save; whole history saved at 'three'; then the late 'two' answer has the higher number and overwrites it.
- Same line, second effect, NEW with the fix (green on #722, red on the fix): whole history begun just before a push, same revision in the end: dropped because a shorter read with a higher number was saved, so the older sessions are not on the device.
- One-line cure tried in /home/user/wt/rc722-var: move `const read = ++workoutReadsBegun;` below the `current` line. Both green, 30/30 of the file still green.
- 09:28 running app, 390x844, fix (proxy holds the first list answer, a second device saves "Check one" then "Check two"): newer copy stays (42 workouts, both checks), opened again without signal both are there. A weigh-in afterwards costs the list 304 / 0 bytes: #722's gain is kept.
- origin/feature/save-shows-at-once (000faf7e) already contains this fix and guards the brothers (askedAt in writeOffline).
- 09:35 CORRECTION: the same drive on #722 (old build, 8546) keeps the newer copy too, so that live run does not show the finding yet. Looking for why (request aborted / cache lock / order).
- With dashboard+records+list all held on the fix: the list stays new, Home's saved figures go back (11 -> 10 workouts this week, 22 -> 21 sets): the brother is real in the running app.
- 09:37 running app again, older answer released only once the app was quiet (pictures recheck-722/sheet2.png): #722 LOSES "Check two" (44 -> 43 on the device; opened without signal it is not in the history, week 4 instead of 5); the fix keeps it (52, both there, week 13). Released earlier, the app's own retries hide it on both versions.
- Price: weigh-in -> list 304 / 0 bytes on both. Once after a late older answer the browser holds the older label, so one full list (580 KB) comes down in the fix run; seen once.
- Random test, 3,000 runs each, server works in any order: saved list older by label and content: #722 159, fix 3, number-after-revision 7. Other account 0, screen backwards 0. "Nothing saved" 0/5/1 was my test reading too early under load (seed 100458 repeated 40 times: always saved).
- Now 3,000 runs each with the server working in the order asked, only answers late (the realistic case).
- Weigh-ins reverse case is still there in save-shows-at-once (server sent 2 rows, 1 kept): publish() at bodyMeasurementStore.ts:196 raises revision, so the guard at :184 drops the newer answer. Number is also taken before the revision there (api.ts:699).
- 09:49 servers stopped, worktrees removed, nothing committed.

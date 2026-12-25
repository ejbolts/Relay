# Review of E1 `feature/same-day-order` at 5ca36fef

**Verdict: merge after fixes** (one two-line fix in a shared file, two sentences of text). The rule itself, the paging and the awards hold.

## Must fix
1. **A session typed in for another day now sorts by the clock of the typing, and "last time" gets worse than before.**
   - The live logger has a Date field and no start time field (`WorkoutLoggerScreen.tsx:2132`; times only show with `initialWorkout`). `liveWorkoutTimes` (`workoutResume.ts:42`) saves finish minus duration as the start, also when the date is another day.
   - Proof in the app at 390 (`rev-order/typed.mjs`, 08:40): yesterday's morning session starts 10:00. Yesterday's evening session is typed in today: Start > Empty workout > Workout details > Date yesterday > Finish. Stored start 08:39. Parent: "last time" is the evening's (right), and it is on top in Sessions. This branch: the morning's (wrong). The chart follows the same rule.
   - Fix I tried: no clock times when the local day of (finishedAt - duration) is not `workoutDate`. Result: stored start null, evening last again; the 71 tests of workoutFinish, workoutResume, extraReps and editAwardLoss pass. It also covers a session started at 00:10 that is dated the evening before. Shared file, so the native app gets it too. Needs its own test.
   - To know: sessions already stored keep their wrong time until edited. "Start 25 workouts before 7 am" (Dawn Patrol, `profile_borders.py:1626`) reads start_time too: nothing stored changes, but a session typed in at 6 am for another day would no longer count.
2. **The release note promises more than it does:** "even if you typed the earlier one in afterwards" (`release.json`, `RELEASE-NOTES.md`). A morning typed in at 21:00 gets start ~21:00 and still comes last, until its start time is set in Edit (`flow.mjs`: wrong before the edit, right after it, 12.7 -> 17.7 kg). Say: "... if you give the earlier one its start time." Same for the pull request's "a morning session typed in that evening" and "To try it" (say how: save, then Edit > Start time).

## Should fix (text only)
3. PR text: "sessions of one day inside one CSV file, **which have no times**" is not right for Hevy and Strong files. They have times; `workout_app_csv.py:189-198` keeps only the date and hashes the time into the id, and `tracker_csv.py:985` creates the sessions in the order of that hash. Run on six days of a Hevy file: morning and evening come out in a random order. Fine to leave, as its own small task (sort by the time that is there).
4. PR text and report: "one web test fails without this change too". `WorkoutReactionControl` "glides the real layout box" passes on the parent (4 of 4) and on this branch (4 of 4) at load 12 to 17. It is a test that sometimes runs out of time, not one that is broken on the parent.

## Optional
5. No test covers `shared_consistency` (`sharing.py:1084`, a friend's calendar day): taking the new order out leaves all 17 tests green.
6. Offset pages while something changes: a day with timed and untimed sessions that spans two pages can lose one row until the next refresh if a backdated session is saved in between (saved order U, A(18:00), then X(07:00): offset 1 gives U, X). Worked out, not run. Both lists drop repeats and reload. Before, only a delete could do this. Not worth code.
7. After #703, `withRestOfDays` still sorts by save time (`historyWindow.ts:82` in the merged copy), so search results can differ from Sessions. The builder says so; it needs an owner.

## Tested and fine
- **Awards, my own data** (2,310 sessions moved, 772 days with 2 to 4 sessions; none/equal/odd start times, 00:10, 23:50, saved days later, equal bests): 2,216 records rebuilt, 2,952 with blocks, borders, badges, collection, both unlock tables, all bests: identical. Only `latest` differs (68 of 529).
- **Server = web:** `newestFirst` on 20 shuffles of 17 accounts, calendar, chart, machine points, feed: 3,139 checks, 0 wrong (parent 849).
- **Pages:** feed and 4 profiles, sizes 1/2/3/5/7/50, strength/cardio/type filters, mixed data: 113 checks, 0 wrong. All paged reads run in one moment.
- Through the API: merging two lifts, changed and cleared start time, moved to another day, untimed, 00:10: sessions, chart, list and "last time" agree.
- In the app: save, edit, delete with Undo, exercise page, logger, reload, offline reload. Old app + new server and new app + old server: no error, nothing lost.
- **Speed** (CPU, alternating, 15 rounds, load 10 to 12, median): older history 430 -> 434.5, exercise page 87 -> 90.8, list 64.7 -> 66.3, calendar all years 135.6 -> 141.8, 3 months the same, feed the same, friends' latest 19.9 -> 21.2, profile calendar 62 -> 67.4; with many double days older history +9, exercise page +9. Save, edit, delete: the same (9 rounds). So 406 -> 427 is mostly noise (really 4 to 9 ms), 106 -> 115 is real but about 6 ms.
- **Bytes before Home** (brotli): +300 (index +295, App -2, ProfileAvatar +7, CSS 0).
- **Tests:** 31 server tests (exit 0), 49 web tests (exit 0). Fix taken out in 10 parts: 9 go red (see 5).
- **Merges:** `editing-cardio-shows-cardio` at e3361903 (08:31) merges cleanly now. At ea3f0dae it conflicted with this branch, #728 and #713 alike, so the builder's claim was right. #703 + #716 + #733 + #742 on top: no conflict, tsc 0, 174 web and 37 server tests pass.
- Pictures: all twelve right, no private data.
- Leaving the cardio lists is reasonable (the read has no start time) and the text says so plainly.

## Not checked
A real phone and the native app's screens; its Jest tests (builder: 293 pass); the full related run (2,814).

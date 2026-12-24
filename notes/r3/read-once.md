# D13. Long histories: the exercise list no longer reads every set (step 1). Step 2 left out.

Branch `feature/histories-read-once`, worktree `/home/user/wt/read-once`, from `origin/develop` (6b2d36a1), since 21:59 UTC **stacked on #720** (`feature/records-assisted-bodyweight`, 7c331bc5, merged in; it brings #695, #714, #716). No PR opened. Scripts and output: `/tmp/relay-review/read-once/`. PR text: `/tmp/relay-review/pr/read-once.md`.

## Done / left / next commands (24 Dec, 22:16 UTC; head 7508f299, pushed)
- **Done:** step 1 built, tested, measured, documented; merged with #720 and measured again.
- **Left:** a reviewer.
- **To repeat:** `python -m pytest backend/tests/test_exercise_list_answers.py`; `both.py same` (#720 alone against #720 with this, all sample accounts; with `ASSISTED=1` a copy with assisted lifts); `python3 measure/server/lock.py both.py time sample-heavy`; `opening.py sample-heavy 5` (reads after a save, old and new servers in turns, ports 8391/8392).

## What changed
`exercise_library_progress` in `backend/app/tracker.py`. One statement: the database counts each lift's sessions (`charted_lifts` in `training_metrics.py`) and returns set by set only the 56 days up to each lift's latest set with an estimate, or the last day trained if none has one. The rest of the function is as before. Nothing is kept in memory. One statement, so an answer can't mix the moments before and after somebody's save; `one_moment` (#696) isn't needed.

The prototype had three things I did differently:
1. It sent one query per lift, so a save in between could make the answer fail.
2. It returned the lifts in another order. Home's Exercise spotlight takes the first of the lifts trained equally often (`spotlightSummary`), and the sample accounts have 409 such ties. The order is now kept.
3. Its check sorted the lifts first, so it didn't see that.

**A mistake of mine, found by comparing old and new:** in a block younger than eight weeks the trend reached back before the block's start. `sample-regular` has such a block; my first random histories didn't. Fixed, and the tests now have one.

## Results on #720 (these count)
Old = #720 alone, new = #720 + this. `sample-heavy`, processor time, median of 7, taking turns on the timing lane (`stacked-heavy.log`, `stacked-both.log`).

| | After a workout | After a weigh-in | Rows |
|---|---|---|---|
| Exercise list | 408 -> 70 ms | 354 -> 66 ms | 28,539 -> 1,470 |
| Personal records | 491 / 489 ms | 472 / 505 ms | 32,071, unchanged |
| History summary for the logger | 408 / 434 ms | 419 / 425 ms | 27,181, unchanged |
| The three together | 1,307 -> 993 ms | 1,245 -> 996 ms | 87,791 -> 60,722 |

- **The list alone:** 4,200 sets 56 -> 18 ms, 730 sets 7 -> 8 ms, an account without workouts 1 -> 3 ms.
- **Same answers:** 36 answers, 649 lifts, in the same order. Also in a copy with 85 assisted lifts, half of the check-ins removed and a quarter of the weights emptied (the sample data has no assisted lift).
- **Tests after the merge:** `test_exercise_list_answers` 9, `test_record_rule` 32, `test_derived_data` 6, `test_personal_records` 49, `test_member_day` 42, `test_training_blocks` 19, `test_conditional_opening_reads` 10, `test_exercise_library` 8, `test_weight_mapping` 6, `test_performance_optimizations` 12. Ruff passes. Not repeated after the merge: the 15 mutations, Home's times, `test_extra_reps`, `test_exercise_edit`.

## Results before the merge with #720
Old = #696 + #690 + D14 merged, new = the same plus this. `sample-heavy`, five years, 27,761 sets. Processor time, median, taking turns on the timing lane.

| | After a workout | After a weigh-in | Rows |
|---|---|---|---|
| Exercise list | 340 -> 60 ms | 328 -> 61 ms | 27,909 -> 740 |
| Personal records | 444 / 450 ms | 337 / 450 ms | 32,071, unchanged |
| History summary for the logger | 376 / 375 ms | 374 / 372 ms | 27,181, unchanged |
| The three together | 1,160 -> 885 ms | 1,039 -> 883 ms | 87,161 -> 59,992 |

Single reads jump by about 110 ms now and then, on either side (337 / 450 above); I think that is Python clearing its memory, not looked into.

- **Other sizes, exercise list:** 4,200 sets 38 -> 18 ms, 730 sets 11 -> 12 ms, an account without workouts 0.7 -> 2.0 ms.
- **Home** (`home1.sh`: a quarter of a core, one person, saved workout, 3 x 3 openings each): shown after 0.49/0.40/0.41 s before and 0.49/0.40/0.40 s now. Everything loaded after 11.6/12.1/11.6 s before and 11.5/10.8/10.4 s now. Five people at once, measured with my first version: Home 1.9/1.7/1.6 and 1.7/1.5/1.7 s, all 17.0/16.2/16.4 and 15.5/14.0/17.5 s, so no clear difference.
- **Same answers** (`both.py same`): 36 answers (17 accounts, every block), 649 lifts, in the same order. Also equal after each save in `opening.py`.

## What #696, #690 and D14 already solve
Nothing of this cost. They stop downloads (#690, D14) and mixed answers (#696); after a save the account's revision moves, and the server works every answer out again.

## Why step 2 is left out
- **What is left** after a save (before the merge with #720, of 1,160 -> 885 ms): records 450 ms and history summary 375 ms, both for five years of training.
- **For whom:** with 4,200 sets the two cost 20 + 50 ms, with 730 sets 21 + 8 ms. Only very long histories would notice.
- **Gain:** the prototype's 1,600 -> 650-740 ms included step 1, so step 2 would add at most about 600 ms of processor time after a save.
- **Risk:** each of the many places that save would have to say which day it changes, and a forgotten one shows old records. The prototype treats unknown saves as "everything changed", which is safe, but a wrongly dated one is not. It also made Home slower for one person (0.5 -> 1.1 s) and gained nothing on the first save after a server start; neither is explained. BACKLOG.md decided against keeping numbers in the same area.
- **If wanted later:** a safer way would be to keep old blocks under a fingerprint of the rows they were worked out from. It can't go stale, but still reads the rows, so it saves less. Not tried.

## Tests
- New `test_exercise_list_answers.py` (8): 4 random three-year histories with three blocks each; the order of the lifts; a session with only warm-ups; no more sets looked at than the trend shows, also for a lift without a weight; after every kind of save. On the old code all but the one about sets looked at pass, so the reference is right.
- 15 mutations, all fail a test. Four survived a run at first (a lift twice in one session counted twice; warm-ups in the second half of the statement; sessions of one day in the wrong order; lifts without a weight read whole); each now has its own case in the tests.
- Passed: `test_exercise_library` 8, `test_weight_mapping` 6, `test_training_blocks` 19, `test_performance_optimizations` 12, `test_conditional_opening_reads` 10, `test_extra_reps` 23, `test_exercise_edit` 12. Ruff check and format pass.
- Not run: browser. The answers are equal, so nothing on screen changes. `releaseBuild` and `releaseAnnouncements` (19 tests) pass; the other frontend tests are left to GitHub's checks.

## Merging
- **#720 first.** It counts an assisted lift as the body less the help. The statement doesn't know the bodyweight of a day, so assisted lifts are read whole (`read_whole` in `charted_lifts`). Without that, an assisted lift whose latest sets have no known bodyweight would lose part of its chart; a test covers it.
- With the other open branches this one adds no conflict. `next-reward` and `popups-wait-for-home` conflict with #720 itself, three old branches with develop.

## What a reviewer should attack
- `has_estimate_rows` against `is_pr_eligible` and `estimated_one_rep_max`: any set where SQL and Python disagree.
- Dates and lifts at the edges: a session exactly 56 days before, a planned future session, a lift whose latest sessions have no estimate, a block that ended.
- The way SQLite reads the statement (`plan.py`). It finds the weeks by date with the existing indexes, with and without `ANALYZE`. With `ORDER BY` in the statement it read every session of each lift instead (64 against 55 ms), so the lifts are sorted in Python.

## Known gaps
- The title of D13, "read once, not three times", is reached only in part: five years are still read for the records and for the history summary, and by the rewards (#682 works on those).
- Wording I suggest for D13: **"The exercise list no longer reads a long history set by set"**, with "Personal records and the logger's history summary still read it whole after a save" as its open rest.

**Merge #720 first** (it brings #695, #714 and #716). This branch contains its commits. Server only, no migration. Planned as [D13 in the review's change list](https://github.com/ejbolts/Relay/blob/3d75093c62b8c8f9ffce311d20a09f97147c7310/docs/reviews/2026-12-24-app-review/CHANGES.md#d13-the-exercise-list-no-longer-reads-a-long-history-set-by-set).

## What changed and why

After every saved workout or weigh-in, the app asks again for the estimates and trends beside your lifts. For that 14 KB answer the server read every set of the whole history: 27,761 sets for five years of training.

**The database now counts each lift's sessions itself, and hands over only the sets of the eight weeks each small trend shows.** That is 632 of the 27,761 sets. The answer is the same, down to the order of the lifts: Home's Exercise spotlight follows the first of the lifts trained equally often.

Assisted lifts are still read whole, because #720 counts them as the body less the help, and that needs the bodyweight of each day.

Nothing is kept between answers, so nothing can go out of date.

## Measurements

Old (#720 alone) and new (#720 with this change) taking turns, on a busy test machine.

| Exercise list, processor time after a saved workout | Before | After |
| --- | --- | --- |
| Five years, 27,761 sets | 408 ms | 70 ms |
| 4,200 sets, the list alone | 56 ms | 18 ms |
| 730 sets, the list alone | 7 ms | 8 ms |

The next table was measured before #720 was merged in, on a server that had #696, #690 and #722.

| Opening after a save, five years, server limited to a quarter of a core | Before | After |
| --- | --- | --- |
| Home shown | 0.40-0.49 s | 0.40-0.49 s |
| Everything loaded | 11.6-12.1 s | 10.4-11.5 s |

With five people opening at once the difference is within the noise (measured with an earlier version of this change). Small accounts spend 1 to 3 ms more.

## How it was verified and how to try it

- **Same answers:** #720 with and without this change gave the same answer for all 17 sample accounts and every training block (36 answers, 649 lifts). So did a copy in which 85 lifts were made assisted, half of the bodyweight check-ins removed and a quarter of the weights emptied.
- **New tests** compare the answer with one worked out from every set: random three-year histories with every kind of set (warm-ups, drop sets, missed reps, no weight, several sessions a day, sessions ahead, two machines, blocks), and again after saving, editing, moving and deleting workouts, merging exercises and adding or deleting a block. Before the merge with #720, the same tests passed on the old code, apart from the one that limits how many sets are read.
- That comparison found a mistake in my first version: in a block younger than eight weeks the trend reached back before the block. Fixed, and the tests now include such a block.
- **An independent reviewer** compared 7,230 answers of 360 random accounts of their own: no wrong number. Their test for charts that end with a set without an estimate is included.
- 15 deliberate mistakes in the new code each made a test fail (before the merge with #720).
- After the merge with #720, 193 related server tests pass (exercise list, #720's record rule, personal records, the member's day, blocks, weight mapping, conditional reads, query counts), and ruff.

**To try it:** `python -m pytest backend/tests/test_exercise_list_answers.py`. By hand: Training > Exercises shows the same numbers as before.

No pictures: nothing on screen changes.

## Risks

- `has_estimate_rows` says in SQL what `is_pr_eligible` says in Python. If one changes without the other, a trend could end too early or start too late. A test for each kind of set checks that they agree.

## What this leaves for later

Personal records (about 490 ms) and the history summary the logger needs (about 430 ms) are still worked out from the whole history after each save. Keeping their old parts would save up to about 600 ms, but only for very long histories (4,200 sets: about 70 ms for both together), and an answer kept too long would be wrong. Left out on purpose.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ no app code changed. The native app reads the same list from the server, so it gets this without an update. To check, save a workout and open Training > Exercises: the latest estimate and trend include it.

Platforms: both (server only)

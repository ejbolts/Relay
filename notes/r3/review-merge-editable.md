> **State (reviewer, D4):** last fix 8384bc13 checked: MERGE, see "Last fix" at the end; second look at 0f751d61 before it; everything above it is about a3db7e70. Own worktree `/home/user/wt/rv-merge-editable` (detached, nothing committed or pushed). My tests: `/tmp/relay-review/rv-merge-editable/tests/` (copy into `backend/tests/`); scripts: `/tmp/relay-review/rv-merge-editable/w/`. Servers stopped.

# Review D4: a workout stays editable after merging (feature/merge-stays-editable)

**Verdict: merge after fixes. Do not merge as it is.** The join of sets is right, but take the repair at start out: it can keep the server from starting, takes earned borders away, and nobody needs it. Every save already joins, so old workouts can be edited without it.

## Must fix
1. **One member's numbers can keep the whole server from starting.** Two cardio entries, each allowed, that together pass a limit of the cardio table (1,440 minutes, 10,000 km, 100,000 kcal; say 13 h + 12 h typed by mistake) make the repair fail in start-up, and every restart fails the same way. Seen with a real server: data made by the released code (`gen_bomb.py`), new release started twice, both "Application startup failed. Exiting."; the released version starts on that data.
   Without the repair, **merging such a pair still answers 500** (released: 200). `test_rv_join.py::test_big_numbers_*`, `::test_long_durations` (5 fail). Fix: leave the two apart when their sum doesn't fit, as for sets and notes.
2. **The start takes an earned, worn border away.** Released code: ten workouts with 6 km at 15 % and 5 km at 1 %, Everest earned and worn, then a merge: still 9,400 m. The new release starts: 7,240 m, the unlock row is deleted at the next look and the border comes off. It also gives a badge nobody earned: 6 km + 5 km become one 11 km walk, "First 10K". Against AGENTS.md, and the builder's "borders, badges and records stay". Cause: average incline times the whole distance; or, if one entry has a typed climb, only that one. Leaving the repair out is not enough: on the branch the merge itself takes Everest away too (`gen_award.py` run with the branch: 9,400 -> 7,240 m, not worn), so the join must keep the climb of both.
   `gen_award.py` (released code), then `ask.py` (branch). Picture: `/tmp/relay-review/media/merge-editable/review-everest-lost-at-start-390x844.png`.
3. **Two longer notes: a workout that saves today is refused.** `fits` allows 2,000 characters, but an account may save 1,000 per exercise (default limit). A workout in progress with 600 + 600, exercises merged meanwhile: 422 "This workout couldn't be saved."; released: 201. An old double with such notes can't be edited either, which is the fault D4 should end. Seen in the browser too.
   `test_rv_join.py::test_two_long_notes_*` (2 fail); on the released code `base/backend/tests/test_rv_base.py` passes. Picture: `review-long-notes-refused-360x780.png`.

## Should fix
4. **Cardio numbers get lost.** One entry with 300 kcal in its sets, the other with 200 kcal on its session: 300 left; heart rate likewise (`::test_calories_typed_on_one_session_only`). Climb in generated histories: 2,100 -> 29 m, 3,589 -> 3,306, 225 -> 691.
5. **Machine settings and supersets are dropped without a word.** Seat 3 and Seat 5: only 3 stays (37 values in 148 joined workouts). The second entry's superset with ANOTHER exercise ends if the first has its own (14 times). The technical reference states the first; the report's "Nothing is lost" is wrong. Keep the other value in the note, or leave such entries apart.

## Optional
6. A merge on another device in the moment a finish is being saved: 422 "Exercise ... was not found"; released: saved. `insert_workout` now reads the merged names before it holds the database. Milliseconds wide; `test_rv_live.py::test_merge_between_reading_the_names_and_saving` (forced).
7. An app older than 1.4.0 with an edit open during the update loses partial and assisted reps and the machine of the second entry's sets. Only because of the repair (`test_rv_flow.py`).
8. A split day with 3-5 reps heavy and 12-15 reps light becomes one entry with 3-5 for all sets.

## Is the rewrite at start worth its risk? No
- It is not needed for "can be edited and saved". I ran the branch without it on three of the same databases: nothing in the history changed, the server starts, Everest stays; an old double opened, edited and saved in the browser and became one.
- What it adds: an old workout shows the exercise once before anybody edits it. #700 already reads both entries as one for "last time".
- What it risks: everybody's history rewritten unasked, no list of what was joined (only a count). `update.sh` makes a backup first, but going back to that loses all training since.
- Leave out `repeated_exercise_repair.py`, its call in `main.py`, its tests and the sentence in the technical reference. The release note stays true.

## Can somebody have an exercise twice on purpose?
Not through the released API: it refuses it. File imports group sets by exercise. In my reading only merges make doubles. In a split it is allowed, see 8.

## Fine
- Generated histories (160 workouts, 148 joined) and the heavy sample (3,562 joined by hand), made by released code, then the new release started: every set with all columns, order and id, notes, machine photos, records, workout rows, comments the same. The only change to a set: 12 without a machine got their entry's only one.
- Two starts at once (3 times); killed in the middle (5 times): database whole, end result as after one quiet start. Writes refused halfway: start stops, database whole, the next start finishes.
- Going back to the released version after the repair: 60 of 60 workouts open and save unchanged.
- A finish sent again after the join is recognised in 120 of 120 cases by the strict comparison; an edit sent twice too.
- Import, double, repair, undo of the import: nothing left behind.
- Time, 3,562 joined: 21.6 s of processor time to the first answer, released 9.2 s.
- The two changed tests (422 -> joined) are right: that check was the fault.
- git merge-tree clean with #688, #700, #683, #691, #697, #707, reimport, cardio-without-signal, cleared-cardio; only release-note lines clash with search-sessions. None of them adds a caller that skips the join. #688 also ends one-exercise supersets; the two fit.

## Not tested
Native app; combined trees run together (only merge-tree and reading); Train together, reactions, video links and photos of a workout with real rows (the join touches none of those tables); a real small server.

# Second look (head 0f751d61)

**Verdict: merge after one small fix (number 1).** All three must-fixes and both should-fixes of the first look are gone, and nothing rewrites history at start any more.

## Should fix, before merging
1. **A set done without a machine is given another exercise's machine when three entries become one.** Bench with a rack, a press without a machine, a press with a cable, all merged into bench: the sets had rack / none / cable and end as rack / RACK / cable. It happens on the second merge, and also when a workout with all three is finished or saved. The report says "never the other's". It is written for good and feeds machine history and normalised weights. The released version leaves such a set alone.
   Cause: `_join` and `_sets_with_machine` fill every set without a machine from the entry's only pin, also the sets that came in with an earlier join. Possible fix: once a set in the entry names a machine, leave the others empty, and write an entry's own pin on its sets whenever the two entries' pins differ, not only when there are two or more.
   `test_rv_second.py::test_two_merges_one_after_the_other_give_no_set_a_machine` and `::test_the_same_in_a_workout_open_during_the_merges` (both fail).

## Optional
2. Three entries of which the first and third fit but the second doesn't (another seat): the third's sets now stand before the second's. No set is lost.

## My first tests
- 12 of 15 pass unchanged, as the builder says. Two expect the dropped repair: right to fail now.
- `test_merge_between_reading_the_names_and_saving` stops at "database is locked": **that is right.** The names are now read after the save has the lock, so another device's merge has to wait and that moment no longer exists. I moved the merge to the last moment it can still happen (`test_merge_at_the_last_moment_before_the_lock`): saved, joined.

## Checked and fine
- **Everest and "First 10K":** released merge or new merge, then all ten workouts edited, then a new release: 9,400 m, border worn, no 10K at every step. The same with #711 and #683 merged in.
- **Generated histories** (two of 50 workouts merged by the branch, one of 120 merged by the released version): every workout edited as three app versions (none, 1.3.0, 1.5.0), then a new release. Notes, settings, supersets, machine photos, all cardio numbers, borders, badges and records stay; for the two of 50, records and awards equal those after the released merge. Only findings 1 and 2 showed. The released version itself changed cardio numbers in 21 and 16 of the 50 workouts at the next new release; the branch changes none.
- **600 + 600 characters:** finish and edit are saved, as two entries.
- **Old double, edited twice** by an app without a version, 1.3.0, 1.4.2 and 1.5.0: saved; short notes join, long notes stay two, partial reps kept.
- **Web, 390x844:** old doubles with Seat 3 / Seat 5 and two supersets, with long notes, and with two walks: opened, edited, saved, nothing lost, no console errors. Picture: `media/merge-editable/review-second-look-390x844.png`.
- **#711 and #683 merged locally:** no conflicts; the builder's two files and `test_scoped_records.py` pass, mine give the same result as without them.

## Not tested
Native app; #711's own tests in the merged tree; #697.

---

# Last fix (8384bc13)

**Verdict: merge.** The set without a machine stays without one; I found nothing lost.

- **My tests:** the two that failed now pass. Of the first 15, 12 pass and the same 3 fail as before, as expected (two want the dropped repair, one stops at the save's own lock).
- **Generated histories:** 135 new workouts (57 with an exercise twice after the merges, 66 with it three times or more, in mixed order): merge, second merge and three more, every one edited (no version, 1.3.0, 1.5.0), finished again as if open during the merges, then a new release. No set, note, setting, machine, superset, border or badge changed.
- **Order: one exception, 3 of the 135.** Bench 60, press A 50, press B 40. Merge B into bench first, then A: the sets end as 60, 40, 50. The first merge joins B to bench across A, which was still another exercise then. Merging A first, or finishing the workout after the merges, keeps 60, 50, 40. Nothing is lost and no record moves. Optional; not worth holding the merge for. Test: `test_rv_second.py::test_order_of_three_after_two_merges[cable]` (fails).
- **Old workout whose only pin is not on its sets** (123 sets emptied that way in a copy of the same histories): every one opens over the API and saves. The server gives the sets nothing: 8 of 8 unchanged as 1.2.0 (field left out) and as 1.3.0 (field empty). The apps themselves put the exercise's only machine on them when they save (`frontend/src/workoutFinish.ts`; 1.3.0 `App.tsx` line 4764). The released version does the same, it is the machine pinned to that very exercise, and this branch doesn't touch it. Sent that way, 45 of 45 kept sets, order and machines, and no set got another exercise's machine.
  In a real browser (390x844) one such workout with the exercise twice was opened, edited and saved; sets, order and machines the same.
- **Diff read in full:** nothing lost. What follows from it: an exercise without a machine beside the same one with a machine stays twice in the workout, and saves.

Not tested: the native app, the finish in a browser.

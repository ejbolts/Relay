> **State, 24 Dec, fifth round (after the second look).** Done and pushed, head 8384bc13. Fixed since 0f751d61: a set done without a machine never gets one. Final PR text: `/tmp/relay-review/pr/merge-editable.md` (the draft below is older). Left: nothing. Servers stopped, trial worktrees removed.
> The repair at start is gone: no history is rewritten unless the person merges exercises or saves the workout. No migration, not stacked.

# D4. A workout stays editable after merging two of its exercises

Branch `feature/merge-stays-editable`, worktree `/home/user/wt/merge-editable`, from develop. No PR opened.

## What was wrong
Merging moved a workout's entries to the exercise that stays. A workout that had both then held that exercise twice, and saving it answered "An exercise can only be added once per workout." for good. The same happened when a workout with both exercises was still open during the merge. After the next update, a cardio session without numbers also took over those of its twin (300 kcal counted as 600).

## What changed
One rule (`repeated_exercises.py`): **two entries become one only when one entry can hold everything of both. Otherwise they stay two, and the workout saves with both.**
- **Joined:** all sets in order at the place of the first, with their ids, the notes, machines and machine settings of both. On a merge (only in workouts that had both), and on every save: finish, edit, auto-save, a retry after a lost answer.
- **Stay two:** a set without a machine beside a machine (the web app gives such a set the only pinned one, and with several refuses to save until each set has one), a machine setting with two values (Seat 3 and Seat 5), two supersets with other exercises, more than 100 sets, notes over the account's limit for one exercise (1,000 characters by default), and always cardio.
- **Split days and workout types** follow the same rule. Two entries with different rep ranges (heavy and light) stay two, and so does cardio.
- **Each cardio entry keeps the numbers of its own session** when sessions are worked out again (a save, or the first start after an update): matched by time and distance, then in order (`own_cardio_metrics`).
- **Another device merges in the moment a save arrives:** finishing a workout now looks up merged exercises after it has the write lock, as an edit already did, so it is saved right.

## Why cardio entries are never joined
Climb is incline times distance of one session, and "First 10K", pace and zone count one session too. Joining took Everest away (9,400 to 7,240 m) and gave a 10K for 6 km + 5 km. Adding climb up would mean writing a guess on the session as if it had been typed, and would still make one long walk of two. Left apart, history and awards are exactly what they were, two long sessions can't pass a table limit, and the released version already shows such workouts as two.

## What is healed, and what can't be
| Situation | Result |
|---|---|
| Workout already double from an earlier merge | Stays as it is. Can be edited; joined when it is saved, if one entry can hold both. |
| Such a workout with cardio | Two entries, both editable, each with its own numbers from now on. |
| A cleared session that an earlier update already gave its twin's numbers | Can't be told from a real one. **Edit metrics** on the session clears it. |
| Split saved double by an earlier merge | Shown as it is. The member can take one entry out. |
| Undo | A merge can't be undone, as before. |

## Old and new versions
Old app, new server: opens and saves all of these. New app, old server: as today. No new field.

## Checks
- `test_repeated_exercises.py` (26 cases) and `test_merge_keeps_history.py`: **generated histories** (4 seeds, two accounts each, 9 workouts with strength, cardio, notes, settings and supersets). One account's merge is left as the released version leaves it, the other's joins and has 3 workouts open during the merge. Merge, edit every workout, start a new release: sets, notes, settings, supersets, sessions, records, borders, badges, muscle volume, calendar and training time are the same at every step and in both accounts. With the old look-up of cardio numbers put back, all 4 seeds fail.
- **The reviewer's tests: 12 of 15 pass as they are, 3 do not.** Two expect the repair at start (`test_calories_typed_on_one_session_only`, `test_import_merge_repair_undo`); changed to expect that nothing is joined at start, they pass. The third, `test_merge_between_reading_the_names_and_saving`, passed until the last commit. It runs a merge inside the save, between reading the names and writing; the save now holds the write lock there, so a real merge would wait, and the test, which runs it in the same request, stops at "database is locked". The same race at the last moment it can still happen is covered by `test_exercises_merged_on_another_device_right_before_a_save` (finish and edit; the finish case fails without the last commit).
- Related files: at the final head: the two new files and `test_exercise_merge.py` (53 cases), tracker, workout revisions, save sessions, client versions, active workouts, auto-save, finished drafts, and the test of the first finding. One commit earlier (before the lock fix): derived data, performance, routines, workout types, cardio records, zones and CSV, set machines, machine photo merge. All pass. Full suites not run; CI does that.
- **With #683 merged locally:** all 12 cases of `test_scoped_records.py` pass, incl. the eight with another device saving first (log, edit and delete a workout among them), and so do both of my files. So D4 needs no stacking on #683.
- **With #711, #697 and #683 merged locally, final head:** the tests of #711 and #697 pass, and so does a trial test (not in the branch) of a number emptied beside a merged twin with 300 kcal: it stays empty after the merge and a new release. The reviewer's tests give the same result there as above. My two files passed with #711 and #697 one commit earlier.
- One existing assertion changed on purpose: `test_tracker.py` expected 422 for one strength exercise twice (now joined).
- **Running app** (sample-regular, 390x844): merge, edit, save; an old double made by the old build, edited and saved in the new one; a merged hill and easy walk with one distance changed (6 to 7 km), the other untouched. No page errors.
- merge-tree at 8384bc13: clean with every open pull request; only the two release-note lines meet `split-editor-in-one-piece`, which has no pull request yet (both bullets stay).

Pictures (`media/merge-editable/`): `workout-saved-before/after-390x844.png` (best pair), `workout-saved-cardio-after-390x844.png` (two walks stay two), `training-merged-workout-before/after`, `workout-saved-old-double-390x844.png`. The two `review-*` pictures are the reviewer's, of the version before.

## What a reviewer should attack
- `own_cardio_metrics` when a twin is deleted and the other one changed in the same edit: with no equal time and distance left, the first session's numbers go on.
- Three and more entries: a later one can only join the entry right before it, so sets keep their order (rack / no machine / cable stays three).
- The editor and the history with one exercise twice (cardio): possible before too, but now it can be saved.

## Draft PR text
**What changed and why.** If you merge two exercises that you did in the same workout, that workout held the exercise twice and could never be saved again. Now its sets, notes and machines come together under the one that stays, and a workout that was open during the merge can be finished. Where one entry can't hold everything (two seat settings, two supersets, very long notes), both stay and the workout still saves. Cardio always stays two sessions, so climbs, longest runs, borders and badges don't change, and each keeps its own numbers after an update. Workouts that already have the fault can be edited again; nothing is changed until you save them.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_repeated_exercises.py backend/tests/test_merge_keeps_history.py`. To try it: log a workout with an exercise of your own and Lat Pulldown, merge yours into Lat Pulldown, then edit and save the workout.

**Risks.** Medium: a merge now rewrites the workouts that had both exercises. No set, note, setting or photo is dropped. A merge can't be undone, as before.

**Android and iOS.** Suggestion, not tested on Android/iOS: open a workout after such a merge, edit and save it; finish a workout in progress that had both exercises; edit one of two merged runs.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

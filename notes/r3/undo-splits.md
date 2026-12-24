# D2. Undoing an import never breaks Home

Branch `feature/undo-keeps-splits`, worktree `/home/user/wt/undo-splits`, on B12 `feature/quick-import-undo`. Pushed. No PR opened; it goes in after B12's.

## What was wrong
The undo deletes the exercises the import had created if no workout uses them. It did not look at splits. A split then pointed at an exercise that is gone, and everything that reads splits answered 500: Home, Splits, the profile's splits for friends, and starting or copying that split.

## What changed
- **The undo keeps an exercise that is in use** (`saved_exercise_setup` in `tracker.py`): by a split, a workout type's exercises, machine settings, matched weights or the live workout. A live workout with such an exercise could not be finished before ("Exercise … was not found").
- **Accounts that are already broken open again** (`routines.py`): a split skips an exercise that no longer exists. Home, Splits, a friend's view, start, copy and save all work. No migration: reading is tolerant, and the next save of the split leaves the lost exercise out.
- **The confirmation says it (M12):** "Borders and badges you earned only with these sessions go too." One plain sentence: naming them (as for one deleted workout) needs the whole history read twice without many workouts.

**What can't be healed:** the lost exercise itself. Only its id is left, its name went with the undo. The day keeps its other exercises; a day that had only this one is empty and can be filled again.

## Same mistake elsewhere
- Exercises are deleted in three places: this undo, a merge, and deleting the account. A merge rewrites splits and workout types to the exercise that stays (existing test). There is no "delete exercise" in the app.
- Workout types already skip a missing exercise, but the undo quietly took it out of the member's list. It stays now.
- Head to Head, hidden exercises and the Home spotlight tolerate or ignore a missing exercise; they do not keep one alive.
- A split deleted while it is the active schedule: handled (`delete_routine`).
- Not covered: a workout in progress on a phone that has not synced yet. The server can't know about it.

## Checks
- `test_import_mapping_undo.py`: 5 new cases (4 ways of use, 1 account broken by the old version, incl. friend's view, start, copy, save). All 5 fail without the change.
- With `test_routines`, `test_split_mixed_days`, `test_workout_type_exercises`, `test_exercise_merge`, `test_training_split`, `test_performance_optimizations`: pass. No extra query on Home or Splits.
- `workoutImport.test.ts` 6 pass; ruff, eslint, prettier, `npm run build` clean.
- **Running app:** the old build, sample-regular: import, put the exercise in a split, undo. Home and Splits answer 500. Then the new build on a copy of that same broken data: both 200, Home shows "Up next: Pull day" with the remaining exercise, no page errors.
- merge-tree with every open branch of this review: clean.

Pictures (`media/undo-splits/`): `home-broken-split-before/after-390x844.png` (best pair), `undo-dialog-before-390x844.png`, `undo-dialog-after-360x780.png` and `-440x956.png`.

## What a reviewer should attack
- An exercise id saved somewhere I did not list (`EXERCISE_SETUP_PREFIXES`).
- The text search for an id in the saved setup (ids are random 36-character ids).
- Old app versions: they get the same answers as before, only without the missing exercise.

## Draft PR text
**What changed and why.** If you import a history, put one of its exercises in a split and then undo the import, Home and Splits fail to load from then on, on every device. The undo deleted an exercise the split still used. Now it keeps every exercise you use in a split, a workout type, your machine settings or a workout in progress. Accounts that already have the fault open again: the split shows without the lost exercise. The undo's confirmation also says that borders and badges you earned only with those sessions go too.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_import_mapping_undo.py`. An account broken with the old version was opened with the new one: Home and Splits load. To try it: import a CSV with an unknown exercise, add it to a split, then Settings > Data & connections > Import history > Undo.

**Risks.** Low. An undo may keep an exercise it removed before. The name of an exercise that an earlier undo deleted can't be restored.

**Android and iOS.** Suggestion, not tested on Android/iOS: open Home and Splits after such an undo, and read the undo confirmation.

Goes in after #(B12).

Platforms: both (server, and the shared confirmation text)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

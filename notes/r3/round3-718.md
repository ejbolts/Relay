# Round 3, #718 (feature/merge-stays-editable), head 19450052, pushed
- `entries_before`/`_same_entries` (repeated_exercises.py) compare save and stored workout before it is replaced; `own_cardio_metrics` is gone. `move_cardio_sessions` (tracker.py) moves session rows, with id, along. `client_versions.py`: older apps' missing fields follow the same matching. `replace_workout` reads the workout again under the lock if another device changed its entries since it was loaded.
- Red before: reviewer's test (300/200), 3 of the typed-number cases, 3 older-app cases, and the merge-just-before-the-save case (red on my own first version: 90 m lost).
- Green on the final code, with #683, #711 and #727 merged in: 122 tests (test_same_entry 57, test_repeated_exercises, test_cleared_cardio, test_cardio_workout_saves, test_scoped_records).
- Green on 7704380c only, before the re-read under the lock: 89 tests (repeated_exercises, set_machines, extra_reps, merge_keeps_history, exercise_merge).
- NOT run locally (queue): test_tracker, workout_revisions, active_workouts, auto_save, cardio_csv/zones, derived_data, performance_optimizations, rep_ranges. CI covers them. Command: scratchpad/718/related.sh through heavy.sh.
- No entry id: every save gives entries new ids, drafts don't keep them, 13 open branches change workoutFinish.ts.
- Left as is: plans (`preserve_rep_ranges`) still go by position for apps before 1.3.0.

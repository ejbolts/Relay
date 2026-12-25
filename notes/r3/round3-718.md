# Round 3, #718 (feature/merge-stays-editable)
Done: patch applied, red (300/200) before; fix in 7704380c, docs in the next commit; both pushed.
- `repeated_exercises.py`: `entries_before` + `_same_entries` compare save and stored workout before it is replaced; `own_cardio_metrics` is gone.
- `tracker.py`: `move_cardio_sessions` moves session rows (with id) along; the sync then goes by place only.
- `client_versions.py`: older apps' missing fields follow the same matching instead of the position.
- Tests: `tests/test_same_entry.py` (table, two random ones, server ones).
Left: test results (logs in scratchpad/718: a.log, c.log, base.log), more related tests, PR text {{CHECKED}}, remove worktree /home/user/wt/r3-718-base.
No entry id: every save writes entries with new ids, the drafts don't keep them, 13 open branches change workoutFinish.ts.

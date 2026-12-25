# Round 3, case 4: #715, a restored import hides a second workout
Branch feature/reimport-knows-exercises, worktree /home/user/wt/reimport. Fix pushed in 85410800.
- Cause: restoring made a new workout; the old deleted id stayed in the memory of the first import and still counted as "deleted".
- Fix: the restoring import keeps `replaced` {deleted id: new id} in its own `import_memory:<batch>` setting. When the memory is read, every fingerprint that knew the old id gets the new one. Undo of that import drops its setting, so the deletion counts again. No migration.
- Settings without `replaced` (written by this branch before the fix): a session that a later import added and an earlier import has as deleted is taken as brought back. Cannot be told from "a second identical session came in a later import, then the first was deleted": then the deleted one is offered again, with the warning "before or around your last import".
- Tests: backend/tests/test_import_restored_sessions.py (red on 86078cfd: all but undo-of-restore, two-sessions-in-one-import, one random seed) and the reviewer's test in test_import_newer_export.py.
- Also changed: identical sessions are matched by name first (2c78a712). In the reviewer's own case the second import gave two workouts called "Morning" and no "Evening", because the file's sessions are taken in the order of their ids. Same for a deleted one: the review named the wrong session.
- A workout logged again by hand after deleting an imported one: the next import that adds something links the two.
- merge-order --pairs (d8a6a8b3): no conflict with this branch. It lists #683 x #718 and #718 x #725 (tracker.py), not ours.
- CI green on d8a6a8b3.
- Final head 58eebc29 (docs only after 2c78a712). CI on 2c78a712 green.
- Broken on purpose, first round on the first version: 4 of 8 changes caught, 4 not. Tests for those 4 were added afterwards, but the second round was not run (dropped for the usage limit). Also not run: 40 more random histories, time of preview and import before/after (scratchpad speed715/t1.py is ready), related files locally (CI ran them).

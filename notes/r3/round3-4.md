# Round 3, case 4: #715, a restored import hides a second workout
Branch feature/reimport-knows-exercises, worktree /home/user/wt/reimport. Fix pushed in 85410800.
- Cause: restoring made a new workout; the old deleted id stayed in the memory of the first import and still counted as "deleted".
- Fix: the restoring import keeps `replaced` {deleted id: new id} in its own `import_memory:<batch>` setting. When the memory is read, every fingerprint that knew the old id gets the new one. Undo of that import drops its setting, so the deletion counts again. No migration.
- Settings without `replaced` (written by this branch before the fix): a session that a later import added and an earlier import has as deleted is taken as brought back. Cannot be told from "a second identical session came in a later import, then the first was deleted": then the deleted one is offered again, with the warning "before or around your last import".
- Tests: backend/tests/test_import_restored_sessions.py (red on 86078cfd: all but undo-of-restore, two-sessions-in-one-import, one random seed) and the reviewer's test in test_import_newer_export.py.

# Round 3, case 1 (#714, feature/no-half-saves)
**Fault:** confirmed on f6519ed1 with the review's patch (POST 201, restore 200, workout in neither).
**Fix (`account_archive.py`):** photos first, then the safety copy, then the lock. `SafetyWatch` reads `PRAGMA data_version` (no cost); when it moved, `same_rows` compares every column of every table the restore replaces, before the lock and again under it. Differs: lock back, new copy, up to 5 times, then 409 `account_changed`. All inside the context manager `replacing_account`, so the body of `restore_archive` keeps its place for #708, #709 and #720 (merged together with ruff clean).
**Neighbours, read, no gap:** import undo reads everything under BEGIN IMMEDIATE; there is no restore from a stored backup; deleting an account makes no copy. A rename in letter case only (workout types are NOCASE) needed COLLATE BINARY.
**Red before on the old code:** the patch's test, a_save_during_a_restore (2), a_photo_added_during, gives_up_when_saves_keep_coming (2).
**Measured (sample-heavy, timing lane, wall ms under the lock):** quiet old 1845, 1359, new 1329, 1291; another member saving every 30 ms: old 1860, 1275, new 1315 (rows compared twice, 97 and 94 ms cpu).
**Stress (stress.py, 60 s, load 60):** old 6 of 96 accepted saves lost, new 0 of 81. data_version: 60,000 rounds, no save unnoticed.
**With #708, #709, #720 merged (trial, not pushed):** the 20 sharing tests and 5 new ones for a sharing choice changed during a restore pass.
**Not done:** changes on purpose (mut.py, in the queue when I stopped); server killed in a restore.
**Seen, not changed (develop too):** `delete_account` reads the photo names before its first write; from reading, a photo another device uploads right then keeps its file on disk.

**CI:** all 1,889 backend tests green on 3050fff1; head 88035e91 adds only #692's CardioScreen line (24 tests pass), its checks were still running (Mobile green).
**Left over:** queued own jobs in heavy.sh (run.sh, mut.py; results in the scratchpad r3-714/t2..t5.log, mut.txt) and the worktree r3-714/trial; both can go.

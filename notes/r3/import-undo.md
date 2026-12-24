# B12. Undoing an import takes a moment

Branch `feature/quick-import-undo`, worktree `/home/user/wt/import-undo`, one commit (a061f19e) on `feature/imports-do-not-block` 36fb922d. Pushed. No PR opened; it goes in after B5's.

## What changed
- `tracker.py`, `undo_import_batch`: the undo loaded every workout of the import with all its rows and deleted them one by one. Now two statements delete the linked cardio sessions and the workouts. What belongs to a workout goes with it through the foreign keys (`ON DELETE CASCADE`), as it already does when an account is deleted.
- Friends' open windows heard of deletions only from the one-by-one deletes, so the undo now tells them itself (`friend_activity.mark`).
- Weigh-ins, exercises, records, photo files and the answer are handled as before.
- The comment in `database.py` and TECHNICAL-REFERENCE no longer say that an undo holds saves longer than the import. It keeps its place in the import turn, so that an undo sent during an import waits instead of being refused.

## Equal to today's result
`build-undo/` compares B5's code and this branch from the same starting data.

- **Data:** the sample accounts, with every table that hangs on a workout filled: photos with files, supersets, machine photos, comments, replies, reactions, notifications, trained-together sessions, linked cardio, records. Also stored awards, a workout in progress for everyone, blocks and splits.
- **Undos:** 5 imports made by the app itself and 26 random batches per seed. Of seed 2 I compared 12 random ones of at most 300 workouts, because the machine was too busy for all 31. The batches claim existing workouts, 10% corrected weigh-ins, used and unused exercises, one workout that is gone and one of another member.
- **Compared after each undo, and again after ten reads by the member and four by a friend:** every row of all 47 tables, the files in every folder, the answer, the messages to open windows, the read-cache counters, what the friend is shown, and awards.

**Result: 43 undos (31 in seed 1, 12 in seed 2), 4,762 workouts, 672 files. Everything equal** except the read-cache counters below. Sign-in tokens are random and left out; new ids and times are treated as equal.

- **One difference, on purpose left as it is:** when a removed workout named a machine photo, the old code expired the saved answers of every account (35 of the 43 undos). The new code expires only the member's own, as deleting a workout without a machine photo always did. Other members' own answers do not depend on these workouts (I read the awards and trained-together queries for this), and shared pages expire with any save. The friend's four pages were equal each time.
- **Foreign keys:** on at every connection the app opens (checked after each undo), and the database's own check found no broken row. A test fails if they are switched off.
- The real database's keys were read too, not only the models': of the 16 links below a workout, 13 delete with it and 3 let go of it. All have an index except two inside `workout_comments`, so each deleted comment looks through the comments once, as before.

## Cost
| | before | after |
| --- | --- | --- |
| Whole history of sample-heavy, 1,652 workouts (one process) | 27.3 s of processor time | 0.5 s |
| Longest undo in the comparison, 1,193 workouts, 314 weigh-ins | 16.4 s | 0.7 s |
| All 31 undos of seed 1 | 48.1 s | 4.9 s |

On a real server (timing lane, one run each, load about 35), a member undid the import of sample-heavy's own CSV export (2,029 workouts) while another member saved a weigh-in twice a second:

| | before (B5) | after |
| --- | --- | --- |
| The undo | 24.5 s | 0.5 s |
| Slowest save by the other member | 8.0 s | 0.5 s |
| Saves refused | 2 of 5 | 0 of 3 |

What is left is mostly working out the records of the remaining history again, as before.

## Other places that delete many workouts one by one
Only one: **Remove sample data** in Settings (`delete_sample_data`). It deletes the 4 sample workouts, so I did not change it. Deleting an account and restoring an archive already use single statements.

## Tests
- `test_import_mapping_undo.py`: 19 pass, 4 of them new.
  - Everything that belongs to the workouts goes, and only that. The list of tables comes from the foreign keys, so a new table has to be added to the test.
  - A training partner keeps the session.
  - Another member's workouts are never reached.
  - 25 workouts take no more queries than 2.
- Broken on purpose: 5 of 5 changes caught (friends not told, foreign keys off, photo files left, any member's workouts, deleted one by one).
- Related tests, 9 files (imports, CSV formats, cardio, photos, friends' windows, read cache): 165 pass.
- Merged with B6 (#690), B11 and #683 without conflicts; the new tests of all five pass together (105).
- `ruff check`, `ruff format --check`: clean. The full suite was not run (AGENTS.md).

## What a reviewer should attack
- A table that belongs to a workout without a foreign key that deletes with it. I found none.
- A listener on deleted objects that I missed. There are two, the read cache and friends' windows; both are covered.

## Known gaps
- Undoing a small import in a long history still works out all records again (about as long as today). B7's narrower rebuild (#683) could be used there later.
- Editing or deleting a single workout that names a machine photo still expires every account's saved answers. It is only extra work, not wrong; not changed here.
- No release bullet: B5's bullet covers it. If you want one: "**Undoing an import:** takes a moment, even for a whole history."

## Draft PR text
**What changed and why.** Undoing the import of a long history kept everybody's saves waiting: 24 seconds for about 2,000 workouts in a test, in which another member's saves waited 8 seconds or were refused. It deleted each workout and its sets one by one. The database now deletes them in two steps, which takes half a second.

**How it was verified and how to try it.** `python -m pytest backend/tests/test_import_mapping_undo.py`. The old and the new undo were compared on sample accounts with photos, comments, supersets and awards: every table, every file and what friends see were equal. To try it: import a long history, open Settings > Data > Import history and undo it.

**Risks.** The undo now relies on the database's foreign keys to remove what belongs to a workout. A test fails if they are off, or if a new table is not covered.

**Android and iOS.** Suggestion, not tested on Android/iOS: undo an import on the web and check that the workouts disappear on the phone.

**No media:** nothing visible changes except the time it takes.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

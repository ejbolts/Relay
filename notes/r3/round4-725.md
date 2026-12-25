# Round 4, case 6: #725 `feature/quick-weigh-in`

**Real, also on develop and in 1.4.2** (`backend/app/tracker.py:1197` on develop). Head before ff3ab8a0, fix 79bf82b4 (pushed, GitHub checks passed). Files: `backend/app/tracker.py`,
`backend/tests/test_weigh_in_records.py`, PR text `/tmp/relay-review/pr/quick-weigh-in.md`. Release note unchanged.

**Cause.** `db.refresh` after the commit fails when the row is gone. The app takes the 500 for "not saved" and sends it again.
**Change.** The answer is read and built inside the transaction, and sent only when the commit worked. Same fields and date format as the list.

In the app (390x844, commit moment stretched to 2 s, another client deletes): before 500, then an automatic 200, and the deleted 73.3 kg was back. After
one 200, no check-in.

New tests: on the reviewed head and on develop the two deletions (new and changed check-in) fail with 500; with the fix all pass. A failing commit gives a
server error and stores nothing.

## Brothers (lines on develop; new workout, edited workout, new cardio, new goal, new comment tried with the same trick, the rest read in the code)
| Save | Answer if deleted in that moment | Does the app repeat it by itself? |
| --- | --- | --- |
| New workout, `tracker.py:3314` | 404 "Workout was not found" | No, but the waiting card offers **Retry sync**, and that brings the deleted workout back |
| Edited workout, `:3714` | 404, and 404 again | No; nothing comes back |
| Cardio session, `:2335` and `:2344` | 500 | No queue; saving again by hand adds it again |
| Cardio edits `:2380`, `:2397`, `:2491`; goals `:2535`, `:2567`; exercises `:1314` to `:1447`; photos `:1653`, `:1694`, `:1822` | 500 | No queue |
| Comments, `comments.py`, reactions | answered normally | nothing to undo |

In #725's own endpoints: import and delete do not read again after the commit.
**Not changed:** if the answer is lost on the way (no connection) and the check-in is then deleted elsewhere, the app still sends it again. That needs a
memory of deletions.

Tests: weigh-ins, body measurements, scoped and personal records, revision, read cache: 103 pass. No new conflict with any branch in open-refs.txt.

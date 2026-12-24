# Review of B12, "Undoing an import takes a moment"

Branch `feature/quick-import-undo` at a061f19e, only the difference to 36fb922d, my own copy. Scripts and output: `/tmp/relay-review/review-reads-undo/`.

## Verdict: merge, after #691

No must-fix, no should-fix, nothing optional.

## Tested and fine
- **Old against new, my own random data.** Six data sets made through the app: real imports for six members, then 200-260 random actions around them: photos, edits, supersets, machine photos, comments, reactions, linked cardio, workouts trained together, corrected weigh-ins, imported workouts deleted by hand, and imported exercises used elsewhere, merged or made favourites. In four sets, three members also restored an archive halfway. Then every import undone in random order: **88 undos, 1,572 workouts, 180 files. No difference** in 46 tables, files, answers and messages. (My script heard the two messages of an undo in another order. That came from how it loads the app; the real server keeps the order.)
- **Other members' saved answers: the claim holds.** Six members kept answers (own pages, awards, feeds, notifications, friends' pages) and asked again after each undo. 3,608 kept answers compared with a server that remembers nothing: none out of date. The code agrees: trained-together badges need the partner's attendance, not the partner's workout; friends' pages expire with any save.
- **Refused half-way:** an error at five later steps, and a database error right after each of the two statements. All rows and files stayed, and nobody was told.
- **The same undo twice at once:** one 200, one 404, friends told once. Another member's import: always 404.
- **Very large:** 5,000 workouts take 0.2 s of processor time, 40,000 take 2.0 s. SQLite here (Ubuntu's 3.45) allows 250,000 values in a statement; the default limit is 5,000 workouts per account. The old code sent the same list.
- **Foreign keys:** on after every undo, also after a restore in the same process (which turns them off only in a connection of its own). No broken row. In the migrated database everything below a workout deletes with it, except three links that are emptied: a trained-together attendance, an exercise's superset and a comment's "reply to". No column points at a workout without a key, except the import's own list.
- **Together with B11, #690 and #691:** no conflict, and the new and changed test files of all four pass (115). No conflict with any other change's branch.
- `ruff`: clean.

## Not tested
- A real live workout based on an imported one. I wrote a saved draft and a live entry straight into the database; both stayed as they were, on both versions.
- Video clips: my uploads were refused. Their tables have no link to a workout.
- Time on a running server and other members' waiting saves: I only read the builder's run.
- The full suite, a browser, the native app.

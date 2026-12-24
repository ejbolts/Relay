# Review of D2, undoing an import never breaks Home (`feature/undo-keeps-splits`, c9046cd2)

**Verdict: merge after fixes.** The fault itself is fixed properly, for new cases and for broken accounts. The two fixes concern only the new sentence about borders and badges, which is not true in every case.

Best pictures (`/tmp/relay-review/review-undo-splits/`): `sheet-broken.png` (broken account: Home, editor, saved), `sheet-ui.png` (import, confirm, undo, Home).

## Fix before merging

1. **The sentence is wrong in two cases** (`frontend/src/workoutImport.ts:195`).
   - *"earned only with these sessions"*: own bench and deadlift plus an imported squat earn Pound for Pound I. The undo takes it, though it was not earned only with the import.
   - *Only check-ins imported*: undoing them also takes Pound for Pound I, and no sentence is shown.
   - Suggestion, for sessions and check-ins alike: "Borders and badges that need this import go too."
2. **A worn border does not go with the undo** (`tracker.py`, `undo_import_batch`). Bench Club III, worn, then undo: friends still saw it in the list and on the profile, and so did the database after Home was read. It went only when the app read `/api/profile/unlocks`. Deleting a single workout clears it at once, through `reconcile_profile_awards`, which the undo never calls. Older than this change, but the sentence now promises it. One line and a test. On the web it was gone within 2.5 s, because the app asks for new rewards itself.

## For another change (not caused here)

3. **Restoring an older backup can still leave a live workout pointing at nothing.** The restore replaces the exercises but keeps the workout in progress. With an exercise added after the backup, saving that workout is refused: 422 "Exercise … was not found". From the code, not tried in the app: the logger then shows "Workout recovery" with only "Retry loading exercises", which can't help. The builder's list of places that delete exercises misses this one.

## Optional

4. The undo does not say that it kept an exercise. It stays in the library even if the split is deleted later.
5. Machine settings that were filled in and emptied again still keep the exercise.

## Tried, and fine

- **Where ids are stored:** I searched models, setting keys and JSON columns. Splits, workout types, machine settings, matched weights and the live workout keep the exercise. Hidden exercises and Head to Head do not, and tolerate the gap. Goals, blocks, notices, borders and partner sessions store none. Home's spotlight falls back (read in code).
- **Merge:** into an exercise the import created, then undo: it stays, everything opens.
- **Broken account:** 23 reading addresses answer 200, also after export and restore. A friend's splits, profile, lifts and workouts: 200.
- **Backup from before the undo, restored:** undo works again and keeps the exercise.
- **Saving a healed split:** renamed in the browser, it kept the other exercise, sets and rep range; the lost id was gone from the database. Older app (1.2.0 or no version): rep range and second workout type kept, although the lost exercise stood before it.
- **A screen still holding the lost exercise:** refused with 422, nothing overwritten.
- **Cache:** a failed answer is not kept; the same server answered 200 right after. An ETag from before the undo gives a new answer, not 304.
- **Does not keep too much:** removed when the split no longer uses it, or when only another member's split does.
- **Live workout:** can be finished after the undo (201).
- **Speed:** 600 sessions, 300 new exercises: 2,123 queries, against 2,120 with the new check switched off. The search took 0.23 s of processor time for the largest possible splits (2.5 MB) and those 300 exercises; the default limit is 100 custom exercises. #697's gain stays.
- **Tests:** the file passes (24). With the old `tracker.py` and `routines.py`, the new cases fail.
- **merge-tree:** conflicts only with the notes branch and three older ones (lock-body-sex, trash-icon, workout-save-notes).

## Not tested

- Starting a workout from the healed split in the browser (my click opened the Start menu).
- Native app (only read), exercise history baselines, dark mode, 200% text, frontend tests.
- One of my three browser runs started with 2,545 MB free, under the 3,000 MB rule. Nothing failed.

Throwaway tests: `/tmp/relay-review/review-undo-splits/t/`.

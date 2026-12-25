# D25 loose ends (branch feature/loose-ends-together, worktree /home/user/wt/loose-ends)

- **Done:** points 3 to 13, and the review's points 1 to 5 (below). Pushed at ea69da6c. All contained branches merged at their heads of 10:06 UTC (#702 6c68124a, #726 ff4379ce, #727 2edf3011, #739 a48be051, #741 2f7ed48f). PR text `/tmp/relay-review/pr/loose-ends.md` and pictures are up to date.
- **Left:** a last merge of #702 (coordinator). Bench not run (load; no clean base). No pull request opened.
- **Next:** open the pull request; watch **Mobile checks**.

## The review's points
1. **600 kg slip:** `referenceSetWeight` only believes `suggested`, no longer `fromPrevious`. New test for Edit and for Resume in `AppPastWorkoutEditing.test.tsx`, both red on the old code. In the browser (sample-admin; 60 ticked, 600 not, 60 ticked): asked after Edit and after Resume, set stays unticked. The "older drafts" assertion is gone; Risks says a running workout may ask once more.
2. **Reward line:** "48 / 50 incl. cardio", one line at 320, 344, 360, 390, 412 and 440 px on the profile and in Collection details; in the finish pop-up at 320 px. New pictures at three sizes.
3. **Weekly review:** small, so done: `profile_collection.py` sends the same words ("+4 incl. cardio", "42 / 50 incl. cardio"; one line at 320 px). Older apps print the unit as it comes. Test red on the old words.
4. **Text:** 2.5 s for a deleted set, 7 days, line break.
5. **Optional:** both done. Undo over Home focuses the button that opens the workout (keyboard: with a ring, tap: without; test red before). The question says "compared with 60 kg", no "reference set"; this sentence is shared, so the native app shows it too.

## Results
- `npm run build` (tsc -b, vite) exit 0 on the final merge: ea69da6c
- Web: 330 of 331 in 6 files, then 232 of 232 in 8 files after the last three merges. The one is "asks every time, from every type to every other", its own 30 s limit, same without this change.
- With #702 at 088f8fe9 the test "preserves later navigation when a split save finishes in the background" failed every time on this branch; with 6c68124a it passes.
- Server: test_profile_unlocks, _collection, _borders, _conditional_awards, test_split_follow_cases pass. ruff, eslint, prettier clean.
- Native: typecheck ok; 37 of 37 in the closest files (exercises, setDetails, collection). The wider run of this morning: 263 of 266, see below.
- Conflicts: none with any branch in open-refs.txt (#737 and #738 included).
- Known on this machine: `savedWorkouts.test.tsx` (native) fails under load on plain develop too.

Logs: /tmp/relay-review/loose-ends/ (vt5.log, vt6.log, py4.log, build5.log, mj5.log, mo4.log).

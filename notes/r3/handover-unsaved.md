# Handover: A9 and A18 (paused 23 Dec, both trees clean, servers and browsers stopped)
- UPDATE 24 Dec: A9 is finished, head 5c6ad0d5, see r3/unsaved.md. A18 must be brought onto it (release bullet conflict).
- A9: `feature/keep-unsaved-split`, `/home/user/wt/unsaved`. A18: `feature/split-editor-in-one-piece`, `/home/user/wt/split-wraps`, head 9cc9d3a1, stacked on A9.
**Done, A9.** Built; asked for merge fix in App.tsx is in; merge-check.sh gave no conflict over 17 branches (before A18 had commits). Related tests pass (time-outs under load needed `--testTimeout=60000`); lint, prettier, `tsc -b` clean.
Browser, sample-regular: all four ways out right at 360, 390, 440 and 1440; sharing line right at 360, 390, 440 and 390 dark. Pictures in `media/unsaved/`.
**Done, A18.** Built; wrapping check BEFORE commit 9cc9d3a1: settings 0 new, 7 fixed; split 0 new, 44 fixed, 3 wider ("Mid / Upper Back" 320-344), since then changed. 77 related tests passed on the first version.
**Not done, A9.** Drive with sample-edge and in dark (an "Unfinished workout" popup blocked it; `ready.mjs` now closes it); before pictures of the split at 360 (failed); other sizes; held start seen in a real browser (unit test only); wrapping check on A9 alone.
**Not done, A18.** `tsc -b`, eslint and tests on the final code (RoutinePanel changed after the last run; add SplitMuscleSheet, RoutineExerciseSearch, WorkoutTypeExercisesEditor, Csv/Archive/Account/Machine tests); before/after media; button drive; wrapping check for split (`--touch`), settings, settings-popups, exercise; workout type exercises editor (same cards); merge-check with A18.
**Not done, both.** `npm run typecheck` in `mobile/` was stopped by me, so no result; its related Jest tests; `r3/unsaved.md` and `r3/split-wraps.md`.
**Next step.** Serve A18 on 8283 and `/home/user/relay-base` on 8284 (`tools/serve.sh`), run `/tmp/relay-review/split-wraps/batch3.sh`, then tests, then the two reports. A18's `dist` is built from 9cc9d3a1; A9's `dist` predates de18e443, so rebuild before serving A9.
**Distrust.** `batch3.log` and any `media/split-wraps/*before*` at 360: cut off by my stop, its "FAILED ... closed" lines are not app faults. The 390x844 log line "after sample-edge FAILED" in `unsaved/batch*.log`: the script, not the app.
sample-edge logs one 404 on the base too. The wrapping check closed the regular account's split tour at its very end (cause not found; could be the new "Discard changes?" question meeting the tool's Escape).
At 200% text the "Edit split" title touches Save at 360, also on the base (shared header, not changed). At 320 three muscles take three lines.

## From A4's review (24 Dec)
Back drops text typed in the exercise note dialog in the logger (seen with A4's build; its base run stopped before that step, so check base first). If base does the same, it belongs to this change: "unsaved changes are never silent".

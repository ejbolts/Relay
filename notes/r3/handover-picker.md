# B3 picker: handover (branch feature/instant-exercise-picker, /home/user/wt/picker, not pushed)
Done: commit 1 (first 16 rows, memo rows, deferred search) and a WIP commit 2 (wrapping, 200% text, release bullet in both files, tests).
Checked on the final source: tsc -b exit 0, eslint, prettier. 320-690 px (18 sizes): filters whole, buttons one line (48 px), no line starts with a dot, no sideways scroll, targets 44+.
Checked in the real app at 360x780 (func.mjs): choose/unchoose by key, Escape and focus return, add two, superset, swap, create from search, filters, add in a cardio workout; no console errors.
wrap-check (regular, logger, before two last CSS fixes): 11 fixed; "New" had 3 not mine, a date alone on its line (intended), and name over "?" at 320 (fixed since, not re-run).
Not done: base-against-mine timing at 4x (regular and heavy, 6 rounds), tapflick.mjs (stopped, no result), bench.mjs, wrap-check re-run + sample-edge, dark mode, 1440 width on the final build, before/after PNGs and GIF, r3/picker.md with PR text, WIP message reworded.
Next step: decide transition (now in the source) or urgent draw on first touch. Urgent copy: /tmp/relay-review/picker/ExercisePicker.urgent.tsx. Then time base against co-trans.
Rebuild and serve: /tmp/relay-review/picker/mkco.sh trans, then serve.sh <port> <folder>. 8267 last served co-wrap2 (urgent), NOT base; base is /home/user/relay-base.
Distrust: t1-regular.log (commit 1 only, load ~35, wide ranges): first letter 1500 to 664 ms, but opening NOT faster (2680 to 2749 ms). The release bullet says "opens sooner": change it unless new timing shows it.
Distrust: ma/ and mb/ pictures (data differed between servers); AppMachinePhotos tests time out at 5 s under load, passed with --testTimeout=60000 before the last CSS fixes; the last 4-file run was stopped by me, no result.
PR #676: git merge-tree was clean, but before commit 2 was finished; run it again.
Tell the lead: A6 must keep the lightMode.css colour rule for .exercise-option-tags em; wrap-screens.mjs line 990 looks for "Add selected", now "Add 2 exercises"; the row's tick is now aria-hidden (aria-pressed says it).

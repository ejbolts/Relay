# Handover: A2 lighter sets (feature/keep-back-off-weights, /home/user/wt/back-off, head bce0bc60, tree clean, not pushed)
**Done:** code, tests, docs, release bullet, 3 commits. merge-check: no conflict with any branch (workoutFinish test moved as asked).
Passing: tsc, build, eslint, prettier, mobile typecheck, backend test_active_workouts 14/14, web related files 435/436, finishReview + restActivityWiring 16/16.
Running app: before/after at 360/390/440 light, 390 dark, 24 sizes with no sideways scroll, two-device sync, reload, finish (`suggested` not saved), sample-heavy/edge/new. Pictures: /tmp/relay-review/media/back-off/.
Main-thread CPU per tap (sample-regular, 36 ticks and 18 adds a side): tick 302 ms base, 274 mine; add set 284 base, 266 mine. Style passes 29 base, 33 mine; layouts 25 base, 28 mine (not explained).
**Not done:** the bench.mjs comparison; the report /tmp/relay-review/r3/back-off.md with the PR text; SubagentHandback with the full report.
**Next step:** serve 8279 (/home/user/relay-base) and 8280 (mine), run /tmp/relay-review/back-off/bench1.sh, pool with pool.py, look at the style/layout difference, write the report.
**Distrust:** the only clean bench pair (b1/*-1) shows my ticks slower (1200 against 636 ms, n=2) at load ~40. It is neither confirmed nor ruled out; the CPU figures do not show it. Delete b1/mine-2 (cut off).
bench.mjs with --runs above 1 fails in the 2nd or 3rd pass on both builds ("Complete set" not found). Never use sample-heavy for anything else while it runs.
Fail or time out on the base too, under load: web "asks every time, from every type" (30 s limit), its native twin (60 s), swapMachine "Browse all" (its Toast mock lacks toastShowing), 2 in savedWorkouts.
Existing native tests changed because they stated the old reps carry-over: loggerState, workout, restActivityWiring (8 to 7 reps), finishReview (types 9, since 7 is now already suggested). No existing web assertion changed.
Not seen on a phone: native was only tested in Jest. sample-edge resumed an older draft, so a pounds account starting a new day is covered by unit tests only.

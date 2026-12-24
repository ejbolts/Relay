# Review, round 2: new commits on #700 and #703, and #684 + #695 + #696 + #700 + #703 together
Heads: #696 212dd7f5, #684 5285018d, #695 3dd8d9e9, #700 ab877d49, #703 15730ba7; develop 6b2d36a1.
Scripts, logs, pictures and the longer notes (`notes-as-found.md`): `/tmp/relay-review/review-joint/`.

## Verdict
**Must-fix: F2 (#700).** Nothing else.
- **#684: merge.** **#695: merge.** (Diffs read and driven with the others; no separate full review.)
- **#700: merge after fixes** (F2), after #696 and #684.
  Someone has uncommitted changes in `/home/user/wt/repeat`, F2 among them: not reviewed.
- **#703: merge**, last. Add the joint test and F1 there.

**Order: #696, #684, #695, #700, #703** (no conflict in this order, it builds, GitHub's four checks pass on each head). #684 must not come after #700: without it, ticking a repeated 100 kg set
puts 100 kg on the 80 kg back-off set. Develop does that today, but Repeat makes it easy to meet.

## Must-fix
- **F2, #700: the older-history read slows down quadratically for an exercise only ever logged as warm-ups**, such as a band warm-up (`backend/app/tracker.py`, `newest` loop in `exercise_history_baselines`).
  CPU median, heavy sample account, develop / ab877d49: 300 such sessions 431 / 536 ms, **600: 374 / 797 ms**, 1,000: not measured / 1,587 ms, all 1,652: 502-596 / 4,326-4,582 ms (`time_warm_clean.log`).
  Patch: `700-warmups-quadratic.patch`, 627 ms for all 1,652 (one run); 99 related tests pass, the comparison below finds no difference.

## Should-fix
- **F1, #700 + #703: Repeat in an open search result seems to do nothing for up to about 5 s** when older history is not loaded yet. "Getting your latest training…" lies under the search dialog.
  `waiting.mjs`; `shots/waiting-search-390x844.png`; `App.tsx` `startWithOlderHistory`. Show the wait on the button.
- **F5, older fault, also on develop, not from these PRs: a planned workout can start with EMPTY rows under "stay at 185 lb".** First start in a new browser, right after the account's only workout was logged elsewhere: joint 4 of 4,
  develop 1 of 1; the second start is right. With one more change after that workout, the first start was right too (1 of 1 on each). The server had answered with the workout 7 s before the tap, so the fault is in the app;
  cause not found. `pounds-first.mjs`. Own task.

## Optional
- **F3, #700:** after an older last session of warm-ups only, the rows say 102.5 kg but the line above lacks "try 102.5 kg": `WorkoutLoggerScreen.tsx:2320` (and native `loggerState.ts:583`) read `.latest`, not `latest_working` (`hint.mjs`).
- **F4:** the texts of #700 and #703 do not say that #696 goes first.

## Joint test
Real browser: search, open, repeat, tick all, finish; two merged exercises, warm-up, back-off sets (`flow.mjs`). Each time all 10 sets were suggested, shown at the tick and saved with their own weight and reps:
online at 390x844, 360x780, 440x956; offline after opening; offline before the search; every answer 5 s late; older history failing; sessions of a partly loaded week (2 Oct, 29 Sep; no week totals); from machine history.
- **185 lb x 12, 12, 8, range 8-12:** next session 185 lb, from loaded and from older history. Develop: 190 lb. 12, 12, 12 plus a back-off at 165 lb: 190 lb.
- **No "- 2.5 / + 2.5" buttons**, also with a set open.
- **New test** `703-search-repeat.test.patch`: passes on the joint tree (and typecheck), fails when any of three rules is taken out (`mutate2.log`). It needs #684 and #700, so it belongs on **#703**, after they are in.

## Also fine
- Server's condensed history against fully loaded history: 40 random accounts with merges, 482 suggestions, no difference, none lost, none twice (`fuzz.mjs`).
- Two devices saving, merging and deleting while two others search: no half workout, no error (`stress.py`; few rounds).
- Develop's app code reading the new server: 227 summaries right (`old.mjs`). `/api/workout-search` is 404 on an older server; how the new app shows that: only read.
- Without such warm-ups #700 is not slower than develop (`time.log`).

## Not tested
Native app, Safari, a real phone. Timings were taken at load 43-77. Editing an old workout that holds a merged exercise twice (known, `merge-editable`).

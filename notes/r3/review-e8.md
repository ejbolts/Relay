# Review E8: feature/exercise-page-memory (fec85f9b) against develop (6b2d36a1)

**Verdict: merge after fixes. Do not merge as it is: it closes a small leak and opens a much larger one.**
Hide / Undo / Show behave the same. The lift-after-lift chain is broken. But after one visit to Exercises, every saved workout now leaves about 2.3 MB behind (sample-heavy); on develop only the new workout itself stays.

## 1. Must fix: each data change now keeps the whole app's old data (new with this branch)
- `ProgressScreen.tsx:257` `toggleSelectedHidden` against `:480` `changeChartZoom` and `:352` `warmProgress`.
- Why: on develop `setSelectedHidden` was renewed with every app render, and `toggleSelectedHidden` with it, so it never pointed at an older render. Now it is renewed only when `selectedExercise` changes (a new object after each refresh). It then takes turns with the two functions that follow the data. Each link also holds that render's `onExercisesMerged`, and through it App's workouts, records and exercises.
- Whole heap before and after, one run each unless stated. The 3.5 MB on develop is mostly code the browser compiles:

| Walk (sample-heavy, 390x844) | develop | this branch | one-ref version (below) |
|---|---|---|---|
| Exercises opened once, then 12 workouts finished | 35.4 to 38.9 MB | **37.4 to 67.2 MB** | 35.4 to 39.0 MB |
| the same, second run, 6 workouts | 36.7 to 38.4 | **38.8 to 54.3** | not run |
| 20 x Hide + Undo on lift pages (two data changes each) | 38.5 to 100.1 | **40.4 to 131.1** (two runs alike) | 37.9 to 37.5 |
- Holder on the branch (retain.py): context `.ss` (toggleSelectedHidden) > `.Mt` (changeChartZoom) > `.ss` > `.Mt` ... without end.

## 2. Must fix: the claimed chain is not fully broken (already on develop)
- Finish a workout, then open a lift, 12 times: develop 35.2 to 65.1 MB, branch 35.9 to 66.0, one-ref 34.7 to 38.1. Link: `warmProgress` (:352, dataRevision) with `openSelectedMerge` (:214, exerciseId).
- Lift page and cardio page in turn, 30 times: own objects about +0.5 MB on develop and on the branch, +0.01 MB with one-ref. Link: `openCardioMerge` (:277) with `toggleSelectedHidden` (:257).
- Fine on the branch: 45 lift visits (at least 181 old contexts kept on develop, none here); 25 cardio visits alone (+2 kB). HistoryScreen makes no chain of its own: its functions hold `exerciseHeaderRef`, not the header.

**Fix I tried:** one ref with `exerciseId, selectedExercise, cardioExercise, onExercisesMerged`; all header functions read from it and have no changing dependency. `/tmp/relay-review/rev-e8/one-ref.patch`. eslint, tsc, build and 55 tests pass. One easy text conflict with feature/back-one-place (the end of `backToExercises`). `warmProgress` and `changeChartZoom` still differ in it; they measured flat, but reading `dataRevision` from the ref too would rule that pair out.

## 3. Should fix: the test guards only one of the pairs
- `ExerciseLibrary.test.tsx:401` is sound: red without the change (`:429`, not the same function), and it checks that the newest refresh runs. But it renders the same `exercises` and no `dataRevision`, so it passes while finding 1 is there.
- `/tmp/relay-review/rev-e8/Chain.test.tsx` changes both and visits a lift and a cardio page: red here, green with one-ref.

## 4. Should fix: comment and size
- The comment (`:224`) is plain, but reads as if "the functions below that follow the exercise" are now free of each other. They are not.
- "0.1 MB a visit" holds with the range on All (measured 85 kB). At the default 3 months it is about 10 kB. Use both numbers in the pull request.

## Behaviour (question 1): no fault found
- The ref starts with the prop and is renewed after every commit, so it is never undefined when Hide is offered, and never older than the function captured before.
- `refreshAfterMutation` reads only `tab` and `activeWorkoutStartedAt` from its render (whether a failed catalogue read is announced); newest is more right. The rest are refs and `captureAccountCacheScope()`, read at the call.
- Account switch: AuthGate keys the app by user id, so the screen unmounts and the ref keeps the last function, as before. Unmount between tap and answer: tested, runs once, no error.
- Own tests (`rev-e8/Rev.test.tsx`) for official, custom and cardio: Hide, leave, render again, Undo, Show, failed request. All pass here; on develop the only difference is that Undo calls the older refresh.
- In the browser (Lat Pulldown, Running), develop and branch: same toasts (one on develop was read too early), same 10 requests, same 16 catalogue reads; Undo pressed on Home; request cut off.

## Run
ExerciseLibrary, ProgressMachineWeights, TrainingBlocks: 51 passed (the only test files that use the screen). tsc 0, eslint 0, prettier 0, build 0. Scripts: `/tmp/relay-review/rev-e8/`. Servers 8481 to 8483 stopped; branch untouched.

## Not checked
Safari's engine, a real phone, account switching in the browser, other accounts' sizes (smaller histories lose less), merge/edit dialogs in the browser with one-ref.

# Part 2: the rewritten fix, 36ac81aa (25 Dec, unit level and reading only; no browser, no app memory)

**Verdict: merge, subject to your memory walks in the app. No must-fix. One should-fix: the test misses the worst chain of part 1.**

- **Your claim holds.** Of everything a render of ProgressScreen keeps, only `backToExercises` and `changeChartZoom` are still renewed. A render that renews the first renews the second twice over: `exerciseId` is in `zoomKey`, and `progress`, so `viewDates`, changes with it. So the way back ends after two renders. Taking `exerciseId` out of `zoomKey` still makes no chain.
- **No other holder found.** `selectRange`, `chooseRange`, `openMachines` never change. TrendChart and ExerciseLibraryList read their functions from refs. HistoryScreen's functions hold `exerciseHeaderRef`, not the header. Effects keep one clean-up each. The first render stays for the page's life, as on develop (`openMachines`): one copy, not growing.
- **Count after garbage collection, own harder test** (exercises, records and revision arriving in separate renders, sessions with points): 3 kept after 60 rounds with visits, 2 after 60 without.
- **Behaviour equal.** One script on develop and on 36ac81aa gives the same 85 lines: cache keys, revisions, requests, preload on touch, block / all / 1 year, new data, pinch, merge from header (lift, cardio), merge from nudge, merge into another exercise, Hide on lift and cardio. My Hide / Undo / Show / failed request / unmount tests pass too.
- **My one-ref patch was not good enough:** `warmProgress` with `changeChartZoom` still made a chain (your 12 is right). My app walks missed it. Drop it.

## Should fix: ExercisePageMemory.test.tsx misses finding 1 on its own
- With only `toggleSelectedHidden` put back to follow `selectedExercise`, the test passes with 4 kept. That is the chain that cost 30 MB in 12 workouts.
- Why: `personalRecords` never changes and almost every round opens an exercise, which cuts that chain.
- `/tmp/relay-review/rev-e8/quiet-saves.patch` (applies to 36ac81aa): records arrive in their own render, and 12 rounds without a visit follow. Then this version passes and each chain put back alone fails: toggle 14, cardio merge 14, cardio hide 14, warmProgress 30, setSelectedHidden 30; also one-ref, fec85f9b and develop with 30. prettier, eslint and tsc are clean.
- Then the test's last comment is true ("12 or more"); today it is not, because the toggle pair leaves 4.

## The test otherwise
- Reliable: 4 kept (1, 14, 17, 18) every time: three copies at once on one core, threads instead of processes, and one worker shared with the other test files. Node 22.24, CI uses 22. The 20 ms wait is enough, since it only has to end the current task.
- The limit of 6 is sensible: right is 4, wrong is 12 or more with the patch.

## Optional
- Comment in ProgressScreen: true and plain. "Until a reload" is slightly too strong: opening a workout from elsewhere also rebuilds the page.

## Run
The four test files that use the screen: 52 passed. tsc 0, eslint 0, prettier 0. All 23 other branches that change ProgressScreen.tsx merge without conflict in that file, and none still uses the removed `progressKey` or adds a renewed function. Not checked: memory in the app (yours), Safari, a real phone.

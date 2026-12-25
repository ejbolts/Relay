# Memory in a long session (second machine, 25 Dec 2026, 12:55 to 13:50 UTC)

> **Correction, 25 Dec 14:45 UTC. The answer below is incomplete, and its fix is wrong.** I measured each action by itself. Mixed, much more stays behind, already on develop: about 2.3 MB for each finished workout followed by an exercise page, about 3 MB for each Hide and Undo (`sample-heavy`). It has the same cause, in the same file: kept functions renewed at different times hold each other's old renders. The 7-line fix below closes one pair and opens a larger one (12 finished workouts: 37 to 67 MB instead of 35 to 39). Found by the independent reviewer (`review-e8.md`). The right fix is #756 (cc693c47). Mixed walk, 12 rounds: develop 22 to 84 MB, #756 22 to 35, all pull requests together with #756 25 to 37.

**Question:** what grows during an hour of logging, changing tabs and scrolling the history as `sample-heavy`, and is never freed?

**Answer:** one thing. Every visit to an exercise's page leaves about 90 kB behind until the app is closed or reloaded. It is on develop already; no pull request makes it better or worse. Everything else levels off.

## How it was measured
- Develop (6b2d36a1) against develop with all 78 open pull requests merged (#676 to #754 except #678, no conflicts), production builds, Chromium at 390x844, 1,652 workouts, no slowed processor.
- Always counted on Home, after closing everything and four forced garbage collections: memory in use, page elements, event listeners. In addition, memory pictures early and late in a walk, compared by type and by who holds the new objects.
- About 990 steps in the browsing walk per build, 700 in the tab walk; no step failed.
- "An hour" is the number of actions, not the clock: the actions of a long session, done faster. A page left alone was watched for 16 minutes by itself.

## Results (memory on Home, MB)

| What was repeated | develop | all together | Verdict |
|---|---|---|---|
| 150 rounds of all four tabs | 20.1 to 21.6 | 21.6 to 23.4 | level: the app's own objects +3 kB / -11 kB; the rest is code the browser compiles |
| 60 rounds of a live workout (weight, tick, add and delete a set, minimise) | 20.4 (round 30) to 20.3 | 20.3 to 20.7 | level |
| 80 past workouts opened | 18.1 to 18.0 | 19.5 to 19.5 | level |
| 40 workouts finished and saved | 22.9 to 26.3 | 23.7 to 27.1 (last 30) | only the 30 new workouts: 4 copies of each (one per list), no older copy kept |
| 40 rounds of Social (feed, a friend's workout, Friends) | 34.2 to 34.9 | 37.9 to 38.7 | level |
| 40 rounds of Body (ranges, history pages) | 35.0 to 35.4 | 38.8 to 39.0 | level |
| 40 rounds of Settings, Notifications, Start | 36.2 to 37.0 | 39.8 to 40.6 | level after round 10 |
| Page left alone, 16 min | 12.7 to 12.9 | 14.1 to 14.3 | level |
| **60 visits to exercise pages** | **18.1 to 23.6** | **19.1 to 24.9** | **grows with every visit, never freed** |

(The rows Social to Settings come after one another in one session, so they start higher.)

## Finding M1: exercise pages leave their rows behind
- **Where:** `frontend/src/ProgressScreen.tsx`, `setSelectedHidden` (a `useCallback` that depends on `onExercisesMerged`) and `openSelectedMerge` / `backToExercises` (depend on `exerciseId`).
- **Why:** `onExercisesMerged` is `refreshAfterMutation` in `App.tsx`, a new function on every render of the app. So the two remembered functions are renewed in turn, and each holds the whole display in which the other was made. That makes an endless chain; every link holds the chart points and session rows worked out for that visit.
- **How bad:** small. About 0.1 MB a visit (5 years of data), so 60 visits cost 6 MB. It only matters for an app that stays open for days. Not a reason to hold anything back.
- **Fix, tried but not pushed:** let `setSelectedHidden` read the newest `onExercisesMerged` from a ref (7 lines, `notes/patches/exercise-page-memory.patch` on my notes branch, made on develop). Same 60 visits: 16.8 to 16.9 MB; the app's own objects -35 kB. Types, lint and build clean, the 50 tests of the three test files that use the screen pass, no conflict with any of the 79 open branches. With all pull requests together (same idea, other hook): 18.0 to 18.2 MB.
- **Test for a pull request:** give the screen a new `onExercisesMerged` and expect `onDetailChange` not to be called again; and Hide after such a change must call the newest one.

## Bounded, by design (no change suggested)
- **Calendar months:** scrolling back in Training adds six months at a time (about 1,080 page elements) and they stay until a reload, on both builds. Measured: 30 more months, with their workouts, take about 9 MB. It ends with the oldest workout (62 months here, so roughly 18 MB; that last figure is worked out, not measured). The new "three months first" rule only affects the first display.
- All caches kept in memory have a limit (60, 40 and 12 entries) or are emptied. Every timer, observer and temporary picture address has its clean-up. The listeners without one are set once for the whole page.
- After visiting everything, the build with all pull requests uses 40.6 MB against 37.0. Part of it is that its walk happened to load more calendar months (random days); on Home at the start it is 16.7 against 15.5.

## Not covered
Safari / iPhone's engine, a real phone, pictures outside the JavaScript memory (decoded photos), and these screens: machine weights, split editor, photo upload, Train together, signing in and out repeatedly.

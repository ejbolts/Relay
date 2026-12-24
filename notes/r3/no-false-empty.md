# B1 The app never says you are empty before it knows: builder's report

Branch `feature/no-false-empty`, worktree `/home/user/wt/no-false-empty`, head `@HEAD@`. Pushed, no pull request opened, working tree clean. It contains `feature/weekly-streak` (pull request 680), which must merge first. It merges without conflicts with `develop` and `feature/keep-unlocked-rewards` (681), and with the seven other open feature branches tried.

## What changed

- **One shared rule** (`frontend/src/homePendingReads.ts`): each of the five opening reads (dashboard, exercises, workouts, records, check-ins) is waiting, shown or failed. Each read marks its own failure. An answer already shown is never replaced by a failure, and this device's saved copies win over the problem card.
- **Home, Training, Exercises and Body** show one card, "Could not load your …" with **Try again**, when something they need failed. After 10 seconds without an answer it says "Still loading your …". Unknown figures are placeholders while waiting and "–" when they failed. Texts that only fit a new account ("Log your first session", "Set up split", "0 workouts logged", "Your log is empty", "No exercises yet", "0 check-ins", …) need the read behind them.
- **Start** can be reached whatever is missing. A refresh that replaces another ends the older requests, so Try again never asks twice.
- **"Start a block"** no longer blinks when blocks are read again (own commit).
- **Outlines** (own commit): Training and Body open behind an outline with their own title and shape, and "Cardio this week" stands in its place from the start for an account that has cardio.
- Release bullet "Loading problems" after "Offline" in `frontend/release.json` and `docs/RELEASE-NOTES.md`; a paragraph in `docs/TECHNICAL-REFERENCE.md`. Version stays 1.5.0.
- Section 12 (the phone's own copy sooner) is **not** in the branch: see Performance.

The first commit still has "WIP:" in its title, because history was not to be rewritten.

## Checks

| Check | Result |
| --- | --- |
| `npx tsc -b`, eslint and prettier on every touched file, build | @TSC@ |
| vitest on the final code: AppOpeningData, AppStartup, AppLaunchPrompts, CardioScreen, homePendingReads, savedSettingsFirst | @TESTS@ |
| vitest before the merge and the last commits: 16 App files (349 tests) and the other related files | pass, but for one load failure below |
| Wrap check at 320 to 440, sample-regular, against the review's baseline | Sessions and Exercises: 0 new. Home: 3 new. Body: 0 new, 9 at more widths. The Home and Body lists are the same on develop today, so none comes from this change. Fixed: 4, all on Home |
| `git merge-tree` with develop, 680, 681 and 7 other feature branches | no conflicts |

Two tests failed under load and passed when run again. `AppOpeningData` "loads the hidden profile once" saw 2 calls twice, at a load of 45 to 60; it then passed in 3 full-file runs on this branch and 3 on develop, taking turns. The cause was not found. `SharedWorkoutHistory` "puts reaction and comment buttons…" waits 1 s for a file loaded on demand; it passes 7 of 7 with a 30 s wait (not compared with develop).

## In the running app

Chromium with sample accounts, develop on one port and this branch on the other, on the same UTC day.

- **Every read failing alone, all failing, each one hanging, all hanging** (sample-regular, without saved copies): the right card on every tab and no false text in any frame. Start opened the logger every time. No console errors. On develop the same cases show "Set up split", "Log your first session", "0 workouts logged", "Your log is empty", "No exercises yet" and "0 check-ins"; a hanging read leaves the tabs on their outline without end, and with everything hanging Start cannot be reached.
- sample-heavy, sample-edge and sample-new: a smaller set of failures, also right. sample-new really is empty and still sees the new-account texts once its reads have answered. On sample-edge, Start opens its "Unfinished workout" question, as on develop.
- **Offline**: with saved copies the normal content and no card; without them, the card on every tab. With copies, all reads failing or hanging also show the normal content.
- **Try again**: "Loading … again" with the button off, "Still loading" after another 10 s, then the content. No request left doubled.
- **A read that fails after you moved to a tab that does not use it** gives develop's toast, "Request failed (500)". Unlike develop, Training and Home then show the card.
- **A brand new account** (real sign-up): every tab is the same as on develop after loading. While loading, the check-in line shows a placeholder until the check-ins arrive, where develop says "Not logged today".
- Sizes: the problem cards on Home, Training and Body at @SIZES@: no sideways scroll, no console errors. Dark mode at 390x844 for every state.

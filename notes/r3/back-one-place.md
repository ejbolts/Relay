# A5 · Back goes one place back

**PAUSED on 24 Dec, 12:10 UTC, by the coordinator (usage limit). Not ready for review or a PR.**

Branch `feature/back-one-place`, worktree `/home/user/wt/back-one-place`, all work committed and pushed (head 1ab95d56). Stacked on A4 (`feature/back-closes-menus`) and A9 (`feature/keep-unsaved-split`), both merged in. Scripts and logs: `/tmp/relay-review/back-one-place/`. My servers and runs are stopped; the C12 trial worktree is removed.

## Done
- Code is complete as far as I know. `appHistory.ts` (new) keeps the order: Home once at the bottom, a tab above it, then what was opened. An exercise, a settings page, Edit Home and (new, see below) an open popup or menu on Home have entries of their own. `HomeEditGuard.tsx`, `settingsGroups.ts` new; `App.tsx`, `ProgressScreen.tsx`, `HistoryScreen.tsx`, `SettingsHub.tsx`, `overlayBack.ts`, `PopupDialog.tsx` changed.
- Found on the way: with Home always at the bottom, Back with a popup open on Home (the finished workout's summary, say) would have left the app. That is why a popup or menu on Home now has an entry until it closes. This also covers a popup opened first thing after launch.
- A settings page shows its own name in the header; the same name under the search box is now only read out.
- Release bullet "One step back" in both files. It stands after "Back and menus", before "Animations", not after "Animations" as assigned: there it conflicted with `feature/restore-keeps-privacy`. Paragraph in `docs/TECHNICAL-REFERENCE.md`. No PARITY line: by its source the native app already returns from a tab to Home and asks before leaving Edit Home (read, not run).
- Existing tests changed on purpose, for a reviewer to look at: `AppMachinePhotos`, `AppWorkoutRecovery` and `AppBackNavigation` wait for the arrow's step back; `AppWorkoutRecovery` and `AppTipTargets` expect the page's own name; `AppBackNavigation` and `AppWorkoutControls` expect `home: 0` in the history entry.

## Checked
- `tsc -b` and eslint passed before the last three commits (heading, import order, tests). NOT run since; prettier was.
- 28 related test files, with a 30 s limit per test because the machine is loaded: 488 passed, 9 failed. 8 failed because of the intended changes above and those tests are updated. The ninth, `AppWorkoutRecovery` "refreshes from the revision the save reported", is NOT explained: it may be load, but it has not been rerun or tried on the base.
- After the updates `AppTipTargets`, `AppMachinePhotos`, `AppWorkoutControls`, `SettingsHub` and `SettingsSearch` pass, as do `appHistory`, `overlayBack` and `AppBackNavigation`. `AppWorkoutRecovery` has not been rerun.
- `git merge-tree` against every `origin/feature/*`: conflicts only with `app-review-working-notes`, `lock-body-sex-inline-measurements`, `trash-icon-only-delete` and `workout-save-notes-button`. The last three already conflicted with develop.
- C12 (`feature/search-sessions`) merges without conflicts. With both merged, `AppSessionSearch`, `useSessionSearch`, `SessionSearch`, `AppBackNavigation` and `appHistory` pass: 69 tests in 5 files (30 s limit per test).

## Cases (`node cases.mjs <port> 390x844`)
- **Old build** (`old-390-first.txt`, `old-first-complete.json`; complete run with an early script; some `ERR` lines there are script faults; the rerun `old-390.txt` stopped at `n7_home_edit`). Confirmed wrong: Back from a tab leaves the app; from an exercise it goes to Sessions, not the list; from a settings page to Home, not Settings; after minimising it reopens the workout; from Edit Home it leaves the app; an exercise opened in a workout has an arrow to the list, not the workout; a reload loses the open exercise and settings page.
- **New build before the popup entry** (`new-before-popup-entry-complete.json`, 58 cases, 46 fully as expected; its text log was overwritten). Script errors or time-outs, so no result there: `n1_tabs`, `n2_exercise_arrow`, `n4_minimise_from_training`, `n7_home_edit_changed`, `p_finish`, `o_exercise_social`, `o_session_exercise`, `o_home_exercise`; `p_popup_home`, `q_three_tabs`, `n1_tab_each` and `o_tour` were marked wrong: the first two by the script (one wrong expectation, one missing), the third because a "New border unlocked" popup took the first Back. In `o_tour` Back left the app with the guide open; the popup entry should fix that, not checked.
- **New build with the popup entry**: only a part was run (`new-390-first.txt`). OK: `n1`, `n2`, `n3`, `n4_minimise`, `n5`, `n7_home_edit`, `n8_popup_first`, `p_popup_home`, `o_session_exercise`. `n4_minimise_from_training` and `n6` failed in the script because an earlier case had left an empty workout running. No result yet for finishing a workout, a changed Edit Home, or a record on Home.

## How to go on
1. `tsc -b`, eslint; rerun `AppWorkoutRecovery` and settle the unexplained failure (also on the base).
2. Full build (`npm run build`). The present `dist` was moved too early and has no `sw.js`; it is also the build of the commit before last. Wait for the build to finish before moving it.
3. Start fresh servers, as the cases change the account: `TMPDIR=/tmp/relay-review/back-one-place serve.sh 8361 /home/user/wt/back-one-place-old` (old build, kept) and `8362 /home/user/wt/back-one-place`.
4. Complete `cases.mjs` on both, output to a file; then the main cases at 360x780, 440x956, 1440x900, dark and other accounts.
5. `realback.mjs` (not run yet): the browser's real Back key in a headed Chromium under Xvfb. Chromium may skip entries added without a tap, which Playwright's Back does not show.
6. A4's and A9's own scripts. `npm run typecheck` and the related Jest tests in `mobile/` (it imports `appNavigation.ts` and `settingsSearchIndex.ts`).
7. Wrap check for the settings and exercise headers, picture pairs, the PR text, then remove the `back-one-place-old` worktree.

## Known gaps to list in the PR
Cardio's log and trend pages: Back leaves Training. The split library and its editor share one entry. An app opened directly on a deep link: Back leaves the app.

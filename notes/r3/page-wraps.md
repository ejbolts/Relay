# A17 The exercise page, cardio and Body stay in one piece: builder's report (UNFINISHED, paused for the usage limit)

Branch `feature/pages-in-one-piece`, worktree `/home/user/wt/page-wraps`, head `8ad8baed`, base `6b2d36a1` (still develop). Pushed, tree clean, no pull request. Servers on 8375 and 8376 are stopped.

## Where it stands

**Done:** all code, tests, the release bullet and the PARITY bullet. The last build (11:31) contains the final code. 10 of the 11 wrapping-check jobs ran on it.

**Left**
1. The wrapping check for `body:heavy` (stopped halfway).
2. Before and after pictures into `media/page-wraps/` (only `sessions-two-layouts.png` is there), and look at each one.
3. Never looked at on the final build: dark theme, 200% text, the cardio "All stats" card at 320 and 344, "Save changes" at 320 to 344, the 3.1M volume chart, the merge dialog.
4. Look at what is still listed for exercise-edge (373) and exercise-heavy (144). I only checked that nothing there is new without a base finding.
5. Card heights at 390 and 440 against the base.
6. `git merge-tree` again, then the final PR text at the end of this file.

**Next commands** (3,000 MB available first, one browser at a time)
```
cd /tmp/relay-review/page-wraps && free -m
bash up.sh                                   # base on 8376, the built worktree on 8375; wait for 200 on both
SHOTS=320,360,390,440 bash run2.sh 8375 after body:heavy     # in the background
python3 cmp3.py base-body-heavy:after-body-heavy
node media.mjs 8376 before; node media.mjs 8375 after        # in the background; never run yet
bash jobs.sh "regular d-stats 320,344 stats" "regular d-edit 320,344 bodyedit" "regular d-dark 390 body 100 dark"
bash mt.sh                                   # merge-tree against every open branch
```
Stop the servers by the pids in `serve-8375.pid` and `serve-8376.pid`, and the uvicorn child of each. `media.mjs` also makes 320 and 344 px pictures.

## Results so far

Wrapping check, 15 widths from 320 to 440 px, base and branch both on 24 December. Findings count one text at one width.

| Screens | regular | heavy | edge |
| --- | --- | --- | --- |
| Exercise page | 161 to 46 | 264 to 144 | 488 to 373 |
| Cardio | 149 to 4 | 149 to 4 | 157 to 4 |
| Body | 245 to 83 | not finished (base 269) | 292 to 18 |
| Friends | 120 to 97 | not run | 67 to 60 |

- Only one finding has no counterpart in the comparison: "Name or UUID" at 320 px. The picture shows it whole; the base showed "Account name" there.
- Most of what is left for the regular account is a name on two lines that the base cut. "Right calf" alone in the last row of Body (80 of the 83) is not fixed; it is a known false alarm.
- Build, prettier and eslint pass. Tests: 10 related files, 169 tests. In the normal run 33 failed (32 in AppMachinePhotos, 1 in ProgressMachineWeights), 15 of them at the 5-second limit with the machine at load 58. Those two files then passed, 48 of 48, with `--testTimeout=90000` on the command line. **They have not passed at the normal limit, so CI has to confirm.**
- 150% text looked at: exercise page, Body, open cardio, friends, share sheet, trend and log at 360 and 412 (the first two at 320 too). This found three things my version had made worse (title "B/o/d/y", friends' names under the weights, "Share / card"); all are fixed and looked at again.
- 690 and 1440 px: the exercise page at both, Body and open cardio at 690 look like the base. The other wide pictures are taken (`lab/b-w-*`, `lab/a-w-*`) but not looked at.

## For the lead

- **Merging:** clean with B1, A6 and C11. Conflicts with `back-one-place` (HistoryScreen.tsx: keep my `.join` line and its `onBack` lines) and with `kept-buddy-badges` and `records-assisted-bodyweight` (release.json: keep both bullets and the comma after "Small changes"). Any branch that adds a bullet directly before "Small changes" meets the same comma.
- **Shared tool:** the `friends` tour in `wrap-screens.mjs` finds the search field by "ccount name". The new placeholder is "Name or UUID", so use `.people-search-form input`. My copy in `/tmp/relay-review/page-wraps/tools/` does.
- **Also in the base, not fixed here, at 150% text:** exercise names in the exercise list have no width at 390 px (A7's list), the cardio trend card runs past the right edge at 360 and 412, and "Block 1M 3M" overlap on the exercise page.

## Known gaps

- At 320 px with 150% text a long exercise title breaks inside a word ("Roman / ian…"); the base showed "Ro…". "0.87x BW" is cut there, as in the base.
- Safari, iOS and Android are not tested.

## What a reviewer should attack

`pulse.css` (`.body-reference-stats` at 19, 22.4 and 24.5rem, `.progress-sessions` at 22.4rem), the friends' lifts at 19rem, and the header of the exercise page with a long name.

## Draft of the PR text (finish after the steps above)

**What changed and why.** On phones, the exercise page, cardio and Body cut names and split numbers from their units. Sessions now put the set under its date on the narrowest phones, exercise names and the line below take up to two lines, Body's three figures stay whole, the cardio buttons sit two by two, the trend dates every second week, and a friend request shows the whole name with its buttons below.

**Platforms:** web (mobile gap recorded in mobile/PARITY.md)

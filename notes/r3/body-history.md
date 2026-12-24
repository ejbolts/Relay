# A13 Body history in the app's colours: builder's report (24 Dec), IN PROGRESS, stopped 17:15 UTC
Branch `feature/body-history-colors` at `c79d56a9`, pushed, nothing uncommitted. Worktree `/home/user/wt/body-history`.
Stacked: C13 `feature/weigh-in-check` (2d2b41b0) and C11 `feature/kinder-weekly-review` (#679, 01713927) are merged in. My servers (8371, 8372) are stopped.

## Done
- **One colour rule** (`changeStatus` in `bodyMeasurementHistory.ts`): green when a change went towards the goal; going further after a reached loss or gain goal is neutral. Used by Body's history, the weekly review and now Home.
- **Home:** "−1.2 kg in 30 days" was green for any loss. It now follows the goal, on the trend card and on the check-in card. It listens to the goals Body reads ahead and adds no request.
- **History table:** a card with the app's colours; grey instead of red; this year's rows show no year; its rules are in `bodyMeasurementHistory.css`, the old ones in `styles.css` and `lightMode.css` are deleted, with unused `body-csv-*` and `body-edit-dialog` rules.
- **Correction to the plan's "why":** the history already judged a change by the goal on `develop`. The wrong green was on Home only.

## Left
1. Compare layouts: base and A (table in a card) against B (two-line rows, `weigh-in/a13b.css`), 360 and 390, both themes, lose, gain, keep, none. Then choose. Only base is photographed in full; of A only "lose" at 390; of B nothing.
2. Decide about "estimate" under each body fat: A drops it. It may be a wanted caution, so keep it in some form or ask.
3. A: the card's top padding is larger than my CSS says (probably `.pulse-card` wins), and body fat sits about 1 px lower than the other columns.
4. Look at: older years, notes, the goal divider and its swipe, the open row menu, the edit form, week and month, pounds, 320 px, 200% text.
5. Release note (bullet after C13's), README, TECHNICAL-REFERENCE, PARITY (the app's `CheckInCard.tsx` still turns any loss green; its history arrows change through the shared rule).
6. Mutations, the mobile body tests (run them, change nothing there), wrapping check, merge-tree with `feature/no-false-empty`, final pictures, report and PR text.

## What not to trust yet
- Tests: eight related files, 116 of 120 passed; the other 4 were my new `HomeWeightTrend.test.tsx`, fixed after that run and then 4 of 4 alone. The eight files were not run together again, nor after C13's last merge.
- Build passed on the code of `0247fb25`, but before that test file was corrected and before C13's last merge (one test only). No type check since.
- Layout A was seen in two pictures only (390, losing, light and dark: `weigh-in/shots/a13-1.png`, old left, A right). Home's new colour was not looked at in the app.

## Next commands
`cd /tmp/relay-review/weigh-in; bash a13serve.sh /home/user/wt/body-history; node hist.mjs 8372 a 390x844,360x780; node hist.mjs 8372 b 390x844,360x780 a13b.css`
Then `python3 a13sheet.py shots/x.png old-gain-light-390x844 a-gain-light-390x844 b-gain-light-390x844`. Base pictures are in `weigh-in/a13/old-*`. (3,000 MB free first; `base.pid` is 8372's server.)

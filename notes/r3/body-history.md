# A13 Body history in the app's colours: builder's report (24 Dec)
Branch `feature/body-history-colors`, pushed at `c693e643`. No pull request opened. **Merge after #679 (C11) and #717 (C13)**: both are merged into it.
**PR text:** `/tmp/relay-review/pr/body-history.md`.

## After the review (F1 to F5, F7)
- #698, #699 and #680 are merged in; no pair with this branch conflicts.
- **Range:** falling out on the other side is grey (87 to 81, 78 to 84.5). If it ends further away than before, the shared status stays "unfavorable", which the native app shows in red as before.
- **Goal to lose:** green uses `safeLoss`, the function behind "Goal reached". It moved from `weighInCheck.ts` to `bodyMeasurementHistory.ts`, because the first imports the second. Low, fast and far-past losses are grey. For a range, only the low limit counts.
- **Label:** only a change towards the goal is judged in words. Shared, so the native app gets it too.
- **Body fat** has hidden text for screen readers ("18% body fat", "No body fat").
- **Home's colour:** the saved goals are read with Home's other saved copies, no extra request. Without a copy it stays grey until Body is opened or the app is opened again.
- Existing tests changed: the two label tests, and the page-boundary test starts at 82 kg, as 90 to 80.8 kg in six weeks is a fast loss.

**A second look should attack:** one much too high check-in turns later losses grey for weeks; a year of daily check-ins costs about 0.1 s in the table on this loaded machine (not measured on a phone); week and month rows measure speed on their averages; `App.tsx` waits for one more device read before Home shows.
**Checked on c693e643:** typecheck and build pass; 183 tests in 10 related web files pass; in the app, a goal set, changed, reloaded and offline gives the right colour; a man's loss to 58 kg is grey on Home and Body.
**Not confirmed:** in the running app, Home green on the first look after a reload and a woman's slow loss to 58 kg in green (unit tests only: my script `weigh-in/light.mjs` had a bug and time ran out); the native Body and review tests on the final code (ran out of time at 200 s, last passed before these changes); a goal removed in the app was last tried before these changes.
**Not done:** F6 ("−0.0 kg" in green); pictures predate the merge of #698, whose grey is a little darker; deliberate mistakes were tried on the low limit only (10 of 10 caught), not on the newest rules.

## What changed
**One rule for green** (`changeStatus` in `frontend/src/bodyMeasurementHistory.ts`), used by Body's history, Home and the weekly review:
| Goal | Green | Grey |
| --- | --- | --- |
| Lose or gain | the change goes that way, also the one that reaches the goal | the other way; going further once the goal is reached |
| Keep a range | coming back towards the range | moving inside it; leaving it |
| None, or before the first goal | never | always |
- **Home:** "−2.5 kg in 30 days" was green for every loss. It now follows the rule, on the check-in card and the Bodyweight card. No extra request: it uses the goals Relay already reads ahead for Body.
- **The table:** the app's colours and spacing, grey ⋮, no red. This year's rows show no year. "estimate" stood under each body-fat number and is now said once, below the table.
- **Narrow phones and large text:** when the columns don't fit, each row's values stand below each other.
- **Old rules deleted** from `styles.css` and `lightMode.css` (246 lines); the table lives in `bodyMeasurementHistory.css`.

**The plan was partly wrong:** the history already followed the goal on `develop` (green or red). The wrong green was only on Home.

## Layouts compared (390 and 360, light and dark, lose, gain, keep, no goal)
| | A: a table (chosen) | B: two lines per row, weight first |
| --- | --- | --- |
| For | dates and numbers in columns, a month is read at a glance; like the native app | a note gets the full width |
| Against | a long note wraps in its column | rows of different heights; the date comes last in a list sorted by date |

## Checks
| Check | Result |
| --- | --- |
| Build, typecheck, eslint, Prettier | pass |
| 75 related web test files | 1,024 of 1,027 pass, see below |
| Tests of the final stylesheet and table | 32 of 32 |
| Mobile typecheck; body, home and review tests | pass; one Home test failed in the busy run and passed alone (50 of 50) |
| 11 deliberate mistakes in the rule, Home and the table | each caught by a test |
| Real app: no goal, set to lose, changed to gain, reload, offline | grey, green, grey, grey, grey |
| Real app: goal to lose removed | green while Undo is offered, then grey, also after a reload; Undo keeps it green |
| Home at 3 sizes, 2 themes, 4 goals | before: green in all 24. After: green for losing and coming back to the range, grey for gaining and no goal |
| Overlaps: 8 widths (320 to 690), 6 text sizes (100 to 200 %), day, week, month, kg and lb | 286 of 288 clean. At 320 with 200 % text a week's dates take two lines |
| Wrap check, Body and Home, 2 accounts, 6 widths | nothing new from this change. One new finding, "Lower" cut off in Home's week strip at 320, is on `develop` too |
| Row menu, `sample-edge`, 6 widths | opens inside the screen, Edit form fits, Delete asks first |

**The 3 failing web tests** are not from this change:
- `AppTabSwitch` ran out of time and passes alone.
- `SharedWorkoutHistory` ("puts reaction and comment buttons") and `AppExerciseSwap` ("asks every time") also fail here on unchanged `develop` (6b2d36a1). GitHub's checks passed on that same commit. Both are waits that run out, so this busy machine is the likely cause; I did not prove it.

**Not checked:** no unit test covers the stacked layout, only the browser run above. The wrap check never reached Home's first state for `sample-regular` (it changes while resizing, on `develop` too) and timed out on the row menu for `sample-edge`, which is why I tested that menu by itself.

## Merging with other open branches (70 newest tried)
| Branch | Conflict | Take |
| --- | --- | --- |
| `no-false-empty` (B1) | one place in `TodayScreen.tsx` | B1's lines, with a plain `<p>` in place of its first |
| `readable-errors-and-colours` | `lightMode.css` | its `.app-tab-start.live:not(.ringing)` rule; leave the body-history block out |
| `app-review-working-notes` | README | both |

## Pictures (`/tmp/relay-review/media/body-history/`, before and after at 360x780, 390x844, 440x956)
Best pairs: `history-lose`, `home-gain`, `history-lose-dark`. Also `history-gain`, `-older`, `-week`, `-edit`, `home-none-dark`, `history-small-phone-after`, `history-large-text-after`.

## What a reviewer should attack
- For somebody keeping 82 to 84 kg, Home's "−2.5 kg" (84.9 to 82.4) is green, because it came back into the range.
- Losing is green for anyone whose goal is to lose, however light. The rule knows no height.
- Home uses the goal in force on the newest check-in's day, so a switch from losing to gaining turns last month's loss grey at once.
- On a new phone the change is grey until the goals are read.
- A change away from the goal has lost its red. A screen reader still hears "opposite to weight-loss goal".
- The native app shares the rule: its arrow after a reached goal turns neutral too. No file in `mobile/` changed except `PARITY.md`.

## Left out
"Avg Week" beside "Avg Monthly" (words shared with the native app); the row menu's shape (A14 makes all menus alike).

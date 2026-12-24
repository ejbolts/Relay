# A8 Home, the calendar and training blocks stay in one piece: builder's report

Branch `feature/home-text-in-one-piece`, worktree `/home/user/wt/home-wraps`, head `a3dca879`, base `6b2d36a1` (still the head of develop). Twelve commits, pushed, no pull request opened. Working tree clean. One commit title still starts with "WIP:" (`7b6b3241`, two test files), because the branch may not be rewritten.

## What changed

**Home**
- Up next lists its exercises one per row, with the set beside the name. On a half-width or narrower card the set sits below the name.
- On a half-width card, "Up next" has its own line and Skip and Edit split sit below it, inside the card. This week gives each day a 44 px row, so the large gap is gone and the workout names show.
- The date is "Thu 24 Dec" where the long one does not fit.
- Recent Friends Activity puts its grey line on a row of its own, so the time and the sets are whole.
- Names in Muscle freshness, the profile card, records, the cardio cards and the check-in card wrap between words instead of being cut. The sparkline and its trend no longer overlap at 360 px and half width.
- The calendar side of a half-width card keeps two-digit dates inside their outlines from 360 px. The rule meant to do this never applied, because the calendar's own rule came later.
- With very large text (a browser font size of 200% on a phone) Home's cards stack in one column.
- A running workout shows its whole name. A name too long for one line takes the row, with Resume below it.

**Calendar legend.** Its rows are balanced wherever it appears, so no type stands alone.

**Training blocks and pop-ups.** "No set date", "8 weeks", "12 weeks" and "Custom" are two by two on phones, each on one line. Pop-up titles are balanced; "React to" goes on the first line and the name and workout on the second when both do not fit.

**Comments and sessions**
- Tapping the comment button brings the last comments and the field into view once the opening movement ends. Focus stays on the button and the keyboard stays closed. It does nothing if everything is already visible or if you scroll meanwhile.
- When you close a long session, or open the next one, and its summary has scrolled off the top, the summary comes back into view.

New shared pieces: `WholeParts.tsx` (keeps the parts between " · " whole) and `afterHeightGlide` in `motionHooks.ts`. No measuring effect without a dependency list; `WorkoutReactionControl.tsx:65-77` is untouched.

## Layouts compared

At 320, 360, 390 and 440 px, in pictures.

- **Up next, full width.** Two columns with the set below the name, or one column with the set beside it. One column was chosen: names stay on one line, and the card is about 15 px taller at 360 px.
- **Up next, half width.** Set beside or below the name. Below was chosen: beside it, the longer names wrapped.
- **This week, half width.** Seven narrow days, or a row per day. Rows were chosen: dates cannot touch, the workout names return, and each day is a 44 px target. The card is taller.

## Checks

| Check | Result |
| --- | --- |
| `npm run build` (runs `tsc -b`) at head | pass |
| eslint on changed ts/tsx, prettier on changed frontend files | pass (`mobile/PARITY.md` fails prettier on base too) |
| vitest, changed and related files | pass, except the two tests below |
| vitest `homeStyles`, `appStyles`, `screenStyles` at head | 8 passed |
| `git merge-tree` with develop, weekly-streak (`23348a5e`), lighter-live-rings (`98f7c1a8`) | clean |

Two tests failed on this machine with the project's own config: one in `WorkoutReactionControl.test.tsx` ("glides the real layout box...") and one in `SharedWorkoutHistory.test.tsx` ("puts reaction and comment buttons..."). Both wait at most 1 s for the emoji sheet to load the first time, and the machine was overloaded (load 50 to 60). With the sheet loaded beforehand, both files pass. I did not run them on the base. Watch these two in CI.

Most related tests ran before the last commits, which change CSS only.

**Wrapping check**, base and branch on the same day (UTC). Counts are text by size, before and after. sample-regular at 320, 344, 360, 390, 412 and 440 px; the other two at 320, 360 and 390 px.

| Screen | regular | edge | heavy |
| --- | --- | --- | --- |
| Home | 105 to 7 | 66 to 36 | 107 to 65 (1) |
| Home, every card at full, half and third width | 846 to 246 | 379 to 140 | 544 to 193 |
| Training blocks | 114 to 22 | 98 to 27 | 135 to 72 |
| Sessions (2) | 47 to 32 | 162 to 162 | 43 to 33 |
| Feed (2) | 62 to 54 | 137 to 136 | 52 to 44 |

(1) The base run missed one state, so its true count is higher. (2) Run on an earlier build of this branch; the commits since do not touch these screens. The blocks runs and heavy's Home runs are from `fc866e16`, one commit before head, which changed only a running workout's card.

"Nothing new" is not fully met. The check lists these as new:
- Half width: the comment count "1" below the reactions at 320 and 344 px.
- Third width: the comment count at 390 to 440 px, and "since Dec 2026" and "since 24 Oct" on two lines at 320 to 360 px, which the base cut off.
- "Planned end 21 Jan 2027" on two even lines at 320 px, sample-edge.

Most of what remains is a long name on two lines where the base cut it.

**Legend.** On the base "Pull" stood alone at 344 to 390 px on Home, Sessions, both profiles and the feed. After: no finding anywhere. Sessions was also measured from 320 to 466 px and at 669 and 690.

**In the running app** (Chromium, sample accounts)
- Comments at 390 px: the field ends 16 px above the tab bar; on the base it stayed below the screen.
- Sessions at 390 px, sample-heavy: opening the next session after a long one left its row at -808 px on the base, 84 px now.
- Home at eleven sizes from 320x568 to 690x829 and 1440x900, with sample-heavy, sample-edge and sample-new: no sideways scroll.
- Dark: Home at half width (360, 466, 690, 1440) and the block dialogs (320, 390, 690, 1440).
- 200% text at 360 and 390: Home at full and half width. The stacking was tried as added CSS on an earlier build, with the browser's font size set to 32 px.
- Console: one 404 for a workout photo with sample-edge, also on the base.

**With pull request 680 (weekly streak).** A scratch merge at half width, 320 to 440 px, with my latest CSS added on top. "5 weeks", "Best 32" and the "?" stay whole; I set those two numbers in the response, because every sample's streak is its best. From 360 px the header lines are whole. At 320 px "5-week streak" and "Last 12 weeks" take two lines. That header belongs to 680, so I left it.

## Known gaps

- Safari, iOS and Android are not tested.
- Block names inside the coloured timeline are still cut where a segment is narrow. The year list shows them whole.
- A very long friend's name is still cut on Home at full width; tapping it opens the profile.
- At 320 px and a third of the width, "In progress" takes two lines and the running workout's name is 12 px.
- At 320 px and half width, two-digit dates still touch their outlines.
- The new block dialog is taller: at 360x780 its last row of choices needs a scroll.
- During the opening movement a card's photo is drawn over its header for a moment in the recordings. It happens on the base too.
- No timing was measured.

## Evidence

- `/tmp/relay-review/media/home-wraps/`: before and after at 360x780, 390x844 and 440x956 for `home-full-width`, `home-friends`, `home-half-width`, `home-half-width-friends`, `calendar-sessions-legend`, `dialog-training-block` and `dialog-reaction-title`; `social-comments-open-before-390x844.gif` and `social-comments-open-after-390x844.gif` (320 px wide, 0.3 and 0.5 MB). All looked at. They show sample-regular, so the last two commits (a running workout's card) are not in them.
- For the pull request: `home-full-width`, `home-half-width` and `dialog-training-block` at 360x780, `calendar-sessions-legend` at 390x844, and the two GIFs.
- Scripts and logs: `/tmp/relay-review/home-wraps/` (`wrap/`, `t5.log`, `build.log`).

## Draft of the PR text

**What changed and why.** On phones, Home broke words and cut names: half-width cards showed "Up next" one letter per line, Edit split ran into the next card, and Up next wrapped exercise names. Up next now has one exercise per row. A half-width This week card has a row per day, and narrow cards keep their words and buttons whole. The calendar's workout types share their rows evenly, and the block dialog's choices and pop-up titles stay in one piece. Opened comments, and the summary of a session you close, come into view.

**How it was verified and how to try it.** Related web tests, and the wrapping check on the base and the branch the same day: Home goes from 105 findings to 7 with a regular account, training blocks from 114 to 22. Set Up next and This week to half width on a 360 px phone, then open the calendar side. In Social, tap the comment button on a card near the bottom of the screen.

**Risks.** Up next and a half-width This week card are taller, and the new block dialog needs a short scroll at 360x780. The page now scrolls by itself after you open comments or close a long session; it does not when everything is already visible.

**Android and iOS.** Suggestion, not tested on Android/iOS: list Up next one exercise per row, and bring opened comments into view without focusing the field.

**Platforms:** web (mobile gap recorded in mobile/PARITY.md)

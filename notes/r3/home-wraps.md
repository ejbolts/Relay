# A8 Home, the calendar and training blocks stay in one piece: builder's report

Branch `feature/home-text-in-one-piece`, worktree `/home/user/wt/home-wraps`, head `38185005`, base `6b2d36a1` (still the head of develop). Nineteen commits, pushed, no pull request opened. Working tree clean. One commit title still starts with "WIP:" (`7b6b3241`, two test files), because the branch may not be rewritten.

## After the review (seven commits, `20b76185` to `38185005`)

1. **Check-in card at large text.** Fixed: every Home card takes the full width of the single column. Checked with all 18 cards shown and the browser's font size at 150% and 200%, saved at full, half and third width, at 360 and 412 px (390 too for full width and for half at 150%; half at 200% only at 360): every card full width, nothing past its card, no sideways scroll. I looked at the full-width pictures at 200% (360 px) and 150% (390 px).
2. **Long comment threads.** Fixed. A thread that fits is shown whole; a longer one opens with its first comment 97 px or more from the top, below the header. After closing, its button is in view (84 px or lower). Checked in the app with 1, 8 and 24 comments in Social at 390 and 360 px, and with 24 on Home (390) and on a friend's profile (390, and 360 with reduced motion). Tests cover 1, 8 and 24; with the old scrolling, or without the closing scroll, the 8 and 24 cases fail.
3. **Long names.** Two lines, then "…", for the profile card, a running workout, and a friend's name at half and third width. The whole name stays in the page's text for screen readers, and on the profile or workout behind the card.
4. **Pull request text.** Real heights and the blank beside a short card are in the draft below.
5. **`revealWhenOpened={!focused}`** stays: it does something. When a second notification points at another workout, the first card loses its target comment for a moment while it is still the focused one. Without the guard it would scroll the page.

Also fixed, found in the recording: while comments opened, a card's photo was drawn over its header (it moved up to 96 px, the exercises up to 352 px). Both now move 0 px. The base has this fault too. My first attempt (`ee064072`) only fixed closing; `38185005` fixes both.

## What changed

**Home**
- Up next lists its exercises one per row, with the set beside the name. On a half-width or narrower card the set sits below the name.
- On a half-width card, "Up next" has its own line and Skip and Edit split sit below it, inside the card. This week gives each day a 44 px row, so the large gap is gone and the workout names show.
- The date is "Thu 24 Dec" where the long one does not fit.
- Recent Friends Activity puts its grey line on a row of its own, so the time and the sets are whole.
- Names in Muscle freshness, the profile card, records, the cardio cards and the check-in card wrap between words instead of being cut. The sparkline and its trend no longer overlap at 360 px and half width.
- The calendar side of a half-width card keeps two-digit dates inside their outlines from 360 px. The rule meant to do this never applied, because the calendar's own rule came later.
- With very large text (a browser font size of 200% on a phone) Home's cards stack in one column.
- A running workout's name takes the row when it is too long for one line, with Resume below it. Long names stop at two lines.

**Calendar legend.** Its rows are balanced wherever it appears, so no type stands alone.

**Training blocks and pop-ups.** "No set date", "8 weeks", "12 weeks" and "Custom" are two by two on phones, each on one line. Pop-up titles are balanced; "React to" goes on the first line and the name and workout on the second when both do not fit.

**Comments and sessions**
- Tapping the comment button brings the thread into view once the opening movement ends: whole if it fits, else from its first comment. Closing a long thread brings its button back. Focus stays on the button and the keyboard stays closed. It does nothing if everything is already visible or if you scroll meanwhile.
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
| vitest, ten changed and related files, at `ffc2bb21` (only CSS changed after it) | 105 of 107 pass; the two are explained below |
| vitest `homeStyles`, `appStyles`, `screenStyles` at head | 8 passed |
| `git merge-tree` with develop, weekly-streak (`23348a5e`), lighter-live-rings (`98f7c1a8`) | clean |

The two failures are "glides the real layout box..." in `WorkoutReactionControl.test.tsx` and "opens comments without the reaction picker..." in `FriendsActivity.test.tsx`. Both wait at most 1 s for the emoji sheet's first load, and this machine is slow. With the sheet loaded beforehand, both files pass in full. The review saw the first one fail on the base too; I did not run the second one there. Watch both in CI.

**Wrapping check**, base and branch on the same day (UTC). Counts are text by size, before and after. sample-regular at 320, 344, 360, 390, 412 and 440 px; the other two at 320, 360 and 390 px.

| Screen | regular | edge | heavy |
| --- | --- | --- | --- |
| Home (1) | 105 to 7 | 66 to 39 | 107 to 50 (2) |
| Home, every card at full, half and third width (1) | 846 to 244 | 379 to 163 | 544 to 187 |
| Training blocks (3) | 114 to 22 | 98 to 27 | 135 to 72 |
| Sessions (3) | 47 to 32 | 162 to 162 | 43 to 33 |
| Feed (1) | 62 to 54 | 137 to 136 | 52 to 49 |

(1) Run after the review, on `ffc2bb21`, `81539d45` or head; the later commits change only friends' names at a third width and the rows of a card while it moves. Home and Feed with sample-regular were repeated at head: Home the same, Feed 44 to 38 at four sizes. (2) The base run missed one state, so its true count is higher. (3) Run before the review's fixes.

"Nothing new" is not fully met. The check lists these as new:
- Half width: the comment count "1" below the reactions at 320 and 344 px.
- Third width: the comment count at 390 to 440 px, and "since Dec 2026" and "since 24 Oct" on two lines at 320 to 360 px, which the base cut off.
- "Planned end 21 Jan 2027" on two even lines at 320 px, sample-edge.
- Long names that now end in "…" on their second line, as asked (sample-edge).

Most of what remains is a long name on two lines where the base cut it.

**Legend.** On the base "Pull" stood alone at 344 to 390 px on Home, Sessions, both profiles and the feed. After: no finding anywhere. Sessions was also measured from 320 to 466 px and at 669 and 690.

**In the running app** (Chromium, sample accounts)
- Comments at 390 px, a thread that fits: the field ends 24 px above the tab bar; on the base it stayed below the screen.
- Sessions at 390 px, sample-heavy: opening the next session after a long one left its row at -808 px on the base, 84 px now.
- Home at eleven sizes from 320x568 to 690x829 and 1440x900, with sample-heavy, sample-edge and sample-new: no sideways scroll.
- Dark: Home at half width (360, 466, 690, 1440) and the block dialogs (320, 390, 690, 1440).
- Console: one 404 for a workout photo with sample-edge, also on the base.

**With pull request 680 (weekly streak).** A scratch merge at half width, 320 to 440 px, with my latest CSS added on top. "5 weeks", "Best 32" and the "?" stay whole; I set those two numbers in the response, because every sample's streak is its best. From 360 px the header lines are whole. At 320 px "5-week streak" and "Last 12 weeks" take two lines. That header belongs to 680, so I left it.

## Known gaps

- Safari, iOS and Android are not tested.
- Block names inside the coloured timeline are still cut where a segment is narrow. The year list shows them whole.
- A very long friend's name is still cut on one line on Home at full width; tapping it opens the profile.
- With a long comment thread the field is at its end, so writing a comment needs a scroll.
- At 200% text on a 360 px phone the check-in's steppers leave out "kg" and "%"; "Last 83.3 kg" just above has the unit.
- At 320 px and a third of the width, "In progress" takes two lines and the running workout's name is 12 px.
- At 320 px and half width, two-digit dates still touch their outlines.
- The new block dialog is taller: at 360x780 its last row of choices needs a scroll.
- No timing was measured.

## Evidence

- `/tmp/relay-review/media/home-wraps/`: before and after at 360x780, 390x844 and 440x956 for `home-full-width`, `home-friends`, `home-half-width`, `home-half-width-friends`, `calendar-sessions-legend`, `dialog-training-block` and `dialog-reaction-title`; `social-comments-open-before-390x844.gif` and `social-comments-open-after-390x844.gif` (320 px wide, 0.3 and 0.5 MB). All looked at. The "after" GIF was retaken at head. The stills were compared with new ones from head: same layout, only sample data differs, so they stay. They show sample-regular, so a running workout's card and the long names are not in them.
- For the pull request (the review's choice), before and after: `home-half-width` at 360x780 and 440x956, `home-half-width-friends` at 390x844, `dialog-training-block` at 360x780, and the two GIFs.
- Scripts and logs: `/tmp/relay-review/home-wraps/` (`wrap/`, `t5.log`, `build.log`).

## Draft of the PR text

**What changed and why.** On phones, Home broke words and cut names: half-width cards showed "Up next" one letter per line, Edit split ran into the next card, and Up next wrapped exercise names. Up next now has one exercise per row. A half-width This week card has a row per day, and narrow cards keep their words and buttons whole. The calendar's workout types share their rows evenly, and the block dialog's choices and pop-up titles stay in one piece. Very long names stop at two lines. Opened comments, and the summary of a session you close, come into view, and a card's photo no longer slides over its header meanwhile.

**How it was verified and how to try it.** Related web tests, and the wrapping check on the base and the branch the same day: Home goes from 105 findings to 7 with a regular account, training blocks from 114 to 22. All 18 Home cards were also checked at 150% and 200% browser text. Set Up next and This week to half width on a 360 px phone, then open the calendar side. In Social, tap the comment button on a card near the bottom of the screen, once with a few comments and once with many.

**Risks.** Some cards are taller. At full width Up next goes from 275 to 291 px on phones 360 to 412 px wide and from 242 to 291 px at 440 px, where every name already fitted on one line. Recent Friends Activity goes from 501 to 541 px. At half width This week lists its days in rows: beside a short card it goes from 117 to 415 px at 390 and 440 px, which leaves a blank beside it. Full width avoids that. The new block dialog needs a short scroll at 360x780. The page now scrolls by itself after you open comments or close a long session; it does not when everything is already visible.

**Android and iOS.** Suggestion, not tested on Android/iOS: list Up next one exercise per row, and bring opened comments into view without focusing the field.

**Platforms:** web (mobile gap recorded in mobile/PARITY.md)

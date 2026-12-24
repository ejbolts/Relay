# Review of A8, home-wraps (head a3dca879)

**Verdict: merge after fixes** (1 and 2). Home at half and third width is far better than the base.

## Must-fix
1. **Large text breaks the Check-in card.** With the browser font at 150% or 200%, at 360, 390 and 412 px, its section is 0 px wide (others 304 to 370) and no weight field or stepper shows. The base is fine at 200%. Cause: the new flex column (`homeLayout.css:28-33`) meets `align-self: start` (`bodyCheckInSettings.css:121-123`). Injecting `.home-section { width: 100% }` inside that media query fixed it. Picture: `rhw/c8.png`.
2. **Opening a long comment thread jumps past its start** (`WorkoutComments.tsx:193-204`). Social, 390x844: the first comment ends at -154 px with 8 comments, -772 with 14, -1458 with 24. Comments are oldest first, so the reader lands at the end. After closing a 14-comment thread its button is at -786 px, still focused but off screen; the base does not move. With 1 and 3 comments it works well. Fix: never scroll the first comment above the header, and test it. Picture: `rhw/c5.png`.

## Should-fix
3. **Long names run to many lines** (sample-edge, 360 px). The profile name takes 7 lines at half width (card 263 to 400 px) and 12 at a third (297 to 526), split inside words. A running workout's name takes 5 at half. The brief says two lines, then "…"; the block name in this change already does that. Places: `pulse.css` `.today-profile h2`, `liveSession.css` h2. Pictures: `rhw/e1.png`, `rhw/e2.png`.
4. **State the heights in the PR.** Measured, base to branch:
   - Up next, full width: 275 to 291 px at 360 to 412, but 242 to 291 at 440, where the base already fitted every name on one line.
   - Friends, full width: 501 to 541 from 360 to 690.
   - This week, half width beside a short card: 117 to 415 at 390 and 440. Readable, but with a large blank beside it. The owner should decide.

## Optional
5. A summary partly behind the friend's profile header (top at 20 px, header ends at 74) is not brought back (`top < 0`, `HistoryWorkoutCard.tsx`). Same on the base.
6. Page Up does not count as "the person scrolled".
7. `revealWhenOpened={!focused}` looks redundant: always passing true failed no test.

## Your questions
- **Block dialog, 360x780:** clear. The last row is visibly cut, and a 35 px scroll reveals it.
- **WholeParts:** worth its 18 lines; I see no CSS-only way. The words read the same, but outside buttons a line becomes 2 or 3 pieces in Chromium's accessibility tree, so a screen reader may stop more.
- **Worth its code?** Yes, except perhaps the rules for cards under 100 px wide (`6.25rem`).
- **New findings and "Planned end":** acceptable. I saw the comment count myself, not "Planned end".
- **Failing tests:** not caused by this change. Each file run alone, load 52 to 64: base failed 4 and 1 tests, branch 1 and 1. Both tests named in the report fail on the base too. Without an idle run I cannot say whether they got slower.
- **Tests:** removing the "person scrolled" guard, or the session scroll, each fails a new test. None was weakened. None guards the layout.
- **PR 680 and no-false-empty:** a merge of all three is clean and builds; Home looks right at 320 to 390 px.

## Tested and fine
Home light at 320, 360, 390 and 440 px (full, half, third) and 690; dark at 360, 412, 440, 690 and 1440, not every layout at each. A touch drag during the opening or loading cancels the scroll. Quick taps on two cards end on the open one. Reduced motion jumps without animation. A notification's comment link lands as on the base. Friend's profile: the next session lands at 84 px (base -569). No new console errors.

## Not tested
Safari, iOS, Android, an on-screen keyboard, real screen readers, copying, translation, scrolling by hand during the smooth scroll, the calendar side of a half card, rearranging cards at large text.

## Pictures for the PR (`media/home-wraps/`)
Before and after of `home-half-width` at 360x780 and 440x956, `home-half-width-friends` at 390x844, `dialog-training-block` at 360x780, and both `social-comments-open` GIFs: 10 files.

# A16 Profiles and the Collection stay in one piece: independent review

Head `f3b116ba`, base `6b2d36a1`. Pictures, scripts, logs: `/tmp/relay-review/review-profile-wraps/`.

## Verdict: merge after fixes

Fix 1 and 2. The layouts are clearly better than the base.

## Findings

**1. Must-fix: the friend's menu still leaves the screen after a turn, with reduced motion and larger browser text.**
- Reproduce: reduced motion on, browser text 150% or 200%, open Blake Tamarind's profile, open "Friends", turn the phone.
- Bad turns: 1 of 15 at 125% (0 of 14 in a second run), 3 of 15 at 150%, 7 of 15 at 200%. Worst: left edge at -212 px on a 320 px screen. Without reduced motion, or at 100% text: 0.
- Evidence: `fail-menu-32px-reduced-320x700.png`, `turn.mjs`, `fail.mjs`.
- Cause: `useMenuOnScreen.ts:25` watches the row and its parents, not the menu, whose own `max-width` (`sharing.css:200`) settles later.
- Fix: start the loop at the menu (`let at = box`). Simulated in the page: 42 turns, 0 bad. Add it to the unit test.
- CSS only is possible (`menu-css-test.css`, 90 turns, 0 bad), but the UUID takes two lines at 320 px and from 440 px the menu no longer starts under "Friends". I would keep the hook.

**2. Should-fix: Time trained is 55 px taller where nothing was broken** (`sharing.css:331-351`).
- For sample-regular at 390 to 440 px the three tiles already fitted: 147 px, now 202.
- Tried on the base, without a media query: row `display: flex; flex-wrap: wrap`, tiles `flex: 1 1 max-content`, `dd { white-space: nowrap }`. Every time stays whole at 320, 360, 390 and 440 px. The card stays 147 px from 390 px (regular) and at 440 px (heavy); elsewhere 225 px, 23 more than the branch. `S-tt.png`.
- PARITY.md and the PR text then need new wording.

**3. Optional: stacked buttons reach too far** (`sharing.css:1784`). At 440 and 466 px both fit beside the name; stacking adds 16 px. `max-width: 27rem` should do (not built).

**4. Optional: lift picker at 320 px.** Four page buttons are 39x44 px, under the 44 px rule (`liftComparison.css:651`). On the base they were 44 but lay 16 px over the arrow, so this is still better.

**5. Optional, same on the base: Head to head at 200% text.** Lift names break letter by letter and "171.5 kg" runs off the card (`S-sc.png`). Add it to the known gaps.

**6. PR text.** Say that the last date also moves on the exercise page's 1M chart (8 px; it was past the edge before).

## Tested and fine
- **Menu at 100% text:** four people, 18 widths from 320 to 1440 px, quick clicks, Esc, leaving while open, scrolling, 568x320 and 320x300: never off to the side, no console errors.
- **Charts against the base:** Home, Body and exercise page, all ranges, three accounts, seven widths (287 states): no label lost, no size changed, no new overlap. Only the last date moved.
- **Goal label:** 20,000 made-up charts, old rule against new: over the plotted line 2,942 to 25, over the goal line 2,003 to 309, worse in none.
- **Own profile:** three accounts, light at 100%, dark at 150 and 200%: no sideways scroll. The very long name goes from 15 lines to 7 at 320 px.
- **Friend's profile, Head to head with real scores, Sessions, an opened long session, delete pop-up:** nothing uglier, desktop unchanged.
- **Stacked buttons:** the right choice on narrow phones. Name and date stay whole and the card is lower at 320 to 360 px.
- **CSS:** app tokens, no wide selectors. The repeated `.whole-part` rules are needed against older `.history-card-summary span` rules.
- **Tests:** 94 pass on a copy; they fail without the ResizeObserver and with the base's `chartLayout.ts`.
- **Rules:** no API change, no private data.

Not tested: Safari, real phones, mobile tests, pinned badges, the wrapping check's counts. Worn borders seen only in the builder's pictures.

## Pictures for the pull request
From `/tmp/relay-review/media/profile-wraps/`, before and after:
1. `profile-own-top-*-360x780.png`: best pair, keep.
2. `profile-friend-menu-*-390x844.png`: keep; finding 1 changes nothing at 100% text.
3. `profile-own-weight-*-390x844.png`: keep.
4. `profile-own-time-*-360x780.png`: **retake "after"** once finding 2 is fixed.
5. Head to head pairs show "? - ?": if used, **retake both** with lifts chosen (`score.mjs`).


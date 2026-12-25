# Review of feature/calendar-keyboard (48f828ea against its parent 2697a476)

**Verdict: merge after fixes.** Two small code fixes and one test. A patch I built and tried: `/tmp/relay-review/rev-calendar/fix.patch`
(SkipLink.tsx, useCalendarKeys.ts; build 0, prettier and eslint ok, 35 calendar/skip-link/AppLoader tests pass). It adds no test yet.

## Must fix
1. **Skip to content skips nothing on four screens:** Cardio trend, Log cardio, an exercise's page, editing a saved workout.
   `SkipLink.tsx:13` knows only `header.page-header` and `.live-workout-header`; these screens have `.overlay-screen-header` inside `main`. Focus lands on
   the whole screen and the next Tab is the Back button. The release note and the pull request text promise it on every screen.
   Repro: `node skip5.mjs`, `node skip4.mjs edit`. On an exercise's page the selector alone is not enough: the content sits in a nested
   `.cached-tab-panel` with `display: contents` (no height), so `shown()` passes over it (`SkipLink.tsx:17`). Both are in the patch; after it the next Tab
   is the first control of the content on all four, and Home, Training, Exercises, Social, Body, Settings, live workout are as before.

## Should fix
2. **The focus can move out of sight in Home's week strip.** `useCalendarKeys.ts:49` focuses with `preventScroll`, and the strip passes no `onMove`
   (`WorkoutCalendar.tsx:640`). Page Down and the down arrow scroll the page there on purpose; then left, right, Home or End move the focus on tiles that
   are off screen, the page stays, and Enter opens a day nobody sees. Repro: `node f1.mjs 8451 390x844` (also 1440x900). With the patch
   (`preventScroll: !!onMove`) the page comes back to the day.
3. **No test notices when the skip link is gone.** Taking `<SkipLink />` out of `AppLoader.tsx` leaves all 46 tests green. One line in AppLoader.test.tsx.
   Add cases for 1 and 2 as well.
4. **#678, not this branch:** `wrap-screens.mjs:184,185,307-309` finds days by `aria-label^=`. Names now start with the date, so these popups become
   "Not reached". Needs `*=` when both are in. (The builder says so too.)

## Optional
5. Pull request text: "Tab lands on the selected day, or on today" is true only for the first visit; later it is the day visited last.
6. "Create workout" is said for today with a split and for a missed day, but both open the plan. Same words as before this change.
7. The `title` repeats date and state after the name ("Sunday, Nov 29 …: Pull missed. Create workout", description "Nov 29 …: Pull missed"). Not new, but
   heard on every arrow key now.
8. `.calendar-day:disabled` in `styles.css:9259` matches nothing any more.

## Tried and fine
- Keys on Training, Home's calendar and strip, a friend's profile, the split preview: month borders, 31 March to 29 February, first and last drawn day,
  weeks from Monday and Sunday, empty account, friend's empty days. 660 random keys on three accounts with a 250 ms slower server: always the expected
  day, one Tab stop, in view, ringed (one mismatch was my script's: older months arrived between its two reads).
- Enter, Space, Escape, Tab, Shift+Tab: focus returns to the day. A deleted workout and a refresh: focus and stop stay, the name changes.
  When older months fail to load, "Try again" is a second stop inside the calendar: right, it is the only way on.
- Alt, Ctrl, Cmd and Shift with a key are left to the browser (tests; taking the line out turns them red).
- Back, Back twice, reload with an open day: same as the parent. The builder's Back table holds.
- Touch: taps, swipes, long press, closing a day: same as the parent, never a ring. Mouse click on the shown link works.
- 32 pairs of pictures at 360/390/440, light and dark (Home, its calendar, Training, the month before, friend, split preview): 27 identical. Two
  differ in 3 and 7 pixels, two in a heading 1 px lower, which the parent does too (8 repeated runs at 360: both looks on both sides), and one lacks
  the Tips badge, which I put down to timing (it shows in the other runs).
- Names and roles through the accessibility tree: group, months, buttons; today, missed, planned, trained and selected are said. Plain buttons are a sound choice.
- Skip link: first stop, 320 px with 200 % text fits, light and dark, no history entry; also right in admin and Videos.
- Speed on a busy machine, 8 alternating rounds, 4x slower, medians new / parent: opening Training 3,437 / 3,470 ms of work, shown after 508 / 467 ms
  (single rounds 301 to 836, so no difference shown), months 2,171 / 2,196, tap 872 / 1,107. A first run of 5 rounds was noisier, same picture.
  Before Home +1.2 KB brotli.
- Taking out 18 parts one by one: 11 turn red, among them every key rule. Green: point 3, the quiet focus mark, keeping the month in place after a key
  (`restoringScrollRef`), the scroll into view, three CSS rules; jsdom lays nothing out, and I saw these work in the browser. No test weakened.
- With #687, #712, #716, #724, #742, same-day-order, back-one-place and loose-ends-together: no conflict, build with tsc 0, 132 tests pass,
  keys and rings fine in the browser. No tip or guide points at a changed name. Release note, parity line, pictures: true, nothing private.

## Not checked
- A real screen reader, Firefox, Safari, a real phone. The skip link on the split page. Wrapping 320-440 (builder's run not repeated).

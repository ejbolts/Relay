# E5: calendar from a keyboard, and Skip to content

Branch `feature/calendar-keyboard`, head 48f828ea. Parent #733 (2697a476) and develop 6b2d36a1 are both in.

## The fault, on the base (develop 6b2d36a1, sample-heavy, 390x844)
- Tab stops: 276 to pass the calendar on Training, 93 on Home with the calendar open, 7 for Home's week strip.
- Tabbing onto "Load earlier months" loaded months as a side effect (4 to 10).
- Before the content: 7 header buttons on Home, 3 on Training. The tab bar comes after the content in the page.

## What changed, and why this way
- `calendarKeys.ts` (pure): which day a key leads to, and which day is the Tab stop. At the edge of the drawn days, arrows and Page keys stay on
  the day; Home/End stop at the first/last drawn day. Up/Down scroll the page on the one-week strip.
- `useCalendarKeys.ts`: one focus and one key handler per calendar. Focus moves straight to the next button; state only decides who has tabindex 0.
- `calendarDayName.ts` (pure): "Friday, Dec 25, 2026, today: Upper body planned. Create workout".
- **Plain buttons in a labelled group, no grid roles.** A complete grid needs a cell around every day and a row around every week, thousands of extra
  elements, or takes "button" away from what a phone's screen reader says. The full date in each name gives what the grid would add.
- Days that can't be opened: `aria-disabled` instead of `disabled`, so they can be reached and read. A click or Enter does nothing.
- `SkipLink.tsx`: a button that moves focus, no #hash and no history entry. Rendered in `AppLoader.tsx`; App.tsx is untouched.
- `routines.css`: one selector, so that the split preview keeps the parent's look without `disabled`.
- Also: `WorkoutCalendar.tsx`, `pulse.css` (ring), `skipLink.css`, `appStyles.ts`, release note, `mobile/PARITY.md`, tests.

## Results (final code 48f828ea unless noted)
- Tests: 46 passed (calendar, keys, names, skip link, AppLoader) and 78 passed (friend's profile, split editor, calendar days, styles). 25 are new.
- Red without the change: 17 failed on the parent. The 25th new test was written later; I saw it fail against my own earlier version (below), not on the parent.
- tsc 0, build 0. eslint 0 and prettier ok on the changed files; PARITY.md fails prettier, on the parent too.
- `keys.mjs`, 390x844 dark and 1440x900 light: every key, Tab out, Shift+Tab back to the same day, Enter, Space, Escape. No console errors.
- `far.mjs`: Page Up every 120 ms walks 62 months to October 2021 in 13 s.
- **The browser's real Back** (`page.goBack()`, every state reached by real keys):

| State | Base | Now |
| --- | --- | --- |
| Day opened with Enter, Back | day closes, focus on that day | same |
| Day opened with a click, Back | focus on that day | same |
| Back again | Settings (the screen before), focus on the page | same |
| After three Page Ups, Back | not applicable | the screen before; the keys added no entry |
| Skip to content on Social or Settings, Back | not applicable | the screen before; no entry added |
| Forward to Social | not run | Social, focus on the page |

- Skip link (code a957fc33, unchanged since): first stop on Home, Training, Exercises, Social, friend's profile, Body, own profile, Videos, Settings, live
  workout. Next Tab is the first control of the content. 60 Tabs in the live sheet never left it; 25 Tabs in an open day never reached the link.
- Pixels against the parent, 360/390/440, dark and light: 63 pairs, 56 identical. Four are Home shots (profile photos, at most 10 of 255), one has 8 pixels
  off by 2 of 255, two have the month heading 1 CSS px lower. That heading variant is not mine: it also came up on the parent (1 of 24 runs).
- Wrap, 320-440, home/sessions/split/friend-profile, regular and edge, against the parent: 1 "new", caused by my changed selector (it opened today's
  pop-up instead of Sunday's; the same day has the same buttons and sizes on both). 6 "at more widths" are noise: the parent against itself also gives 6.
- Timing, 4x slower CPU, alternating: opening Training 4,877 ms before, 4,906 ms now (33 months both). Focus on a tap 2.7 and 3.2 ms. An arrow key 4 to 12 ms
  (median per round), at most 24. A test counts drawn months: only the one left and the one entered, of 26.
- Merge: `merge-order.py --pairs` names no conflict with my branch (also #742); `git merge-tree` with #687 is clean. Trial merge with #742, #687,
  editing-cardio and back-one-place: tsc 0, 115 tests passed. That was before the last two-line fix in `useCalendarKeys.ts`.

## Two mistakes of mine, both fixed
- 032e56a1 put the Tab stop into a React transition. It then waited for older months being drawn, and Tab went to an older day instead of leaving.
  Fixed in 48f828ea, with a test.
- `git add -A` committed the `.venv` link of the worktree in b22f2bd4. Removed in 56c702a8; the link's path (no secret) stays in the branch's history.
  A squash merge leaves it out. Other builders' worktrees have the same link and `.gitignore` doesn't catch it: worth a check.

## For the reviewer to attack
- Older months arriving while keys are held, and a scroll by touch right after a key (`showDay` against the anchor logic in `WorkoutCalendar.tsx`).
- `contentStart()` in `SkipLink.tsx`: it depends on `.cached-tab-panel`, `.page-header` and `.live-workout-header`.
- Page Up at the oldest drawn month stays on the day until older months are there; a quick press there does nothing.

## For the lead
- #678's `wrap-screens.mjs` finds days by the start of their name. After this change use `aria-label*=` (my copy: `/tmp/relay-review/calendar-keyboard/tools/`).
- On #698/#733 all days of the split preview are faded to half; on the base only coming days. Not mine, left as it is.

## Not checked
- No real screen reader, no Firefox or Safari. Reading mode of NVDA/JAWS goes day by day; the arrow keys reach the calendar only in focus mode.
- Skip link on the admin screen and while editing a workout. Pixels and wrap were taken before the last fix, which changes no look.
- The three phone sizes were used by touch only for the pictures; the full key walk ran at 390 and 1440, the split preview at 360/390/440.

# Review of feature/calendar-keyboard (48f828ea, parent 2697a476), work notes

Findings so far (own list, before reading the builder's report):
- F1 should-fix: Home's week strip, focus can move out of sight. useCalendarKeys.ts:49 focuses with preventScroll, WorkoutCalendar.tsx:640 gives no onMove. ArrowDown/PageDown scroll the page there (on purpose), then ArrowLeft/Right/Home/End move the focus on tiles that are off screen and the page does not come back. Repro: rev-calendar/home.mjs (sy=658..705, seen=false).
- F2 should-fix after merge (#678): docs/.../tools/wrap-screens.mjs:184,185,307-309 finds days by aria-label^="View 1", ^="Create workout"; names now start with the date, so those popups become "Not reached".
- F3 optional: today with a split, and a missed day, say "Create workout" but open the plan (same words as the parent).
Fine so far: keys on Training (heavy desktop, regular phone), leap day, month ends, Enter/Space/Escape and focus back, Tab/Shift+Tab, friend's profile, Home calendar, touch taps/swipes/long press same as parent, Back/reload same as parent, merge with the 8 named branches clean, mix builds (tsc) and 132 closest tests pass.
- F4 must-fix (one line): SkipLink.tsx:13 looks for header.page-header / .live-workout-header only. On Cardio trend, Log cardio, an exercise's page and editing a saved workout the header is .overlay-screen-header inside main, so the link lands on the whole screen and the next Tab is the Back button: it skips nothing. Repro: rev-calendar/skip5.mjs, skip4.mjs edit. The pull request text says it leads past the buttons on every screen.
- F5 should-fix: taking <SkipLink /> out of AppLoader.tsx leaves all 46 tests green.
- Perf: no difference (13 rounds alternating). Bytes before Home +1.2 KB brotli.

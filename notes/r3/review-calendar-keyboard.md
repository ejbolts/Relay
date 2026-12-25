# Review of feature/calendar-keyboard (48f828ea, parent 2697a476), work notes

Findings so far (own list, before reading the builder's report):
- F1 should-fix: Home's week strip, focus can move out of sight. useCalendarKeys.ts:49 focuses with preventScroll, WorkoutCalendar.tsx:640 gives no onMove. ArrowDown/PageDown scroll the page there (on purpose), then ArrowLeft/Right/Home/End move the focus on tiles that are off screen and the page does not come back. Repro: rev-calendar/home.mjs (sy=658..705, seen=false).
- F2 should-fix after merge (#678): docs/.../tools/wrap-screens.mjs:184,185,307-309 finds days by aria-label^="View 1", ^="Create workout"; names now start with the date, so those popups become "Not reached".
- F3 optional: today with a split, and a missed day, say "Create workout" but open the plan (same words as the parent).
Fine so far: keys on Training (heavy desktop, regular phone), leap day, month ends, Enter/Space/Escape and focus back, Tab/Shift+Tab, friend's profile, Home calendar, touch taps/swipes/long press same as parent, Back/reload same as parent, merge with the 8 named branches clean, mix builds (tsc) and 132 closest tests pass.

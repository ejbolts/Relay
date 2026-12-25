# Review of feature/undo-keeps-splits-fix (6f014a2a on 8c64bf03) — in progress

Own list from the diff (before reading the report)
- copy_routine checks "may I see this member" before it waits for the lock and reads their split after it (stale answer).
- Capture reads split and history before the lock; the refusal text ("choose another exercise there") has no "there" when capturing.
- Leftover case, read in the code: the web logger refuses to open a live workout with an unknown exercise at all
  (App.tsx:937, "Workout recovery", only button "Retry loading exercises"). To be tried in the browser.
- Races on a real server, two sign-ins, random offsets: before 5 broken in ~600 rounds (type exercises 2, edit 1, capture 1 ...), after 0; no 5xx, no locked.
- Leftover case CONFIRMED in the browser without a race, on parent and fix: offline start with an imported exercise, undo elsewhere, back online ->
  "Workout recovery", only "Go back / Retry loading exercises"; no finish, no discard, no swap; survives reload; Home only offers Resume to the same screen.
  Finished offline instead: card "Exercise <uuid> was not found. Discard / Review workout"; Review opens the same dead end. Sets are kept but unreachable.
- Each of the 9 begin_write calls taken out one at a time: 1 to 4 tests red each. The given test turns red without the lock in create_routine.

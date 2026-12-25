# Review of feature/undo-keeps-splits-fix (6f014a2a on 8c64bf03) — in progress

Own list from the diff (before reading the report)
- copy_routine checks "may I see this member" before it waits for the lock and reads their split after it (stale answer).
- Capture reads split and history before the lock; the refusal text ("choose another exercise there") has no "there" when capturing.
- Leftover case, read in the code: the web logger refuses to open a live workout with an unknown exercise at all
  (App.tsx:937, "Workout recovery", only button "Retry loading exercises"). To be tried in the browser.

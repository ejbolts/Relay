# Review joining-edits (in progress)
- merges clean with finish-says, #727, #731, #730, #712; CONFLICT in App.tsx with back-one-place
- FOUND (ran in app, 8374, live workout running): type 77.5, open link (waits), type 22.5 back, browser Back -> Training; editor hidden but still "open", session never opens, server says 2 members, no message. Cause: popstate leaves editingWorkout set; effect App.tsx:888 waits for it. Fix: in restoreNavigation, when leaving 'log' while trainJoinWaitingRef and neither unsaved nor saving -> setEditingWorkout(null).
- Toast is the only word about the wait, gone after 5 s.
- 77 web tests: 76 pass, 1 timeout under load (not-friends toast), to rerun
- mobile + web hooks drop the sync on refusal, so `unanswered` cannot block after a refusal.
- merge() in active_workouts.py: 9 repeated over partner's own correction back to the start value (8) wins (remote == base). Already so with Retry before this change.

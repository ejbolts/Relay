# Review: popups-wait (A11), b2bc9ccc

(In progress. Worktree /home/user/wt/rv-popups, ports 8386-8388, files in /tmp/relay-review/rv-popups/.)
## Evidence so far
- 187 related tests pass (11 files). Build of b2bc9ccc made by me.
- Startup (brotli, files named in index.html): #699 324,324; #681 323,197; this 327,105. +2.8 kB (0.9 %) over #699, about half of it #681 and #686. Fine.
- Next day, coming back: review opens 0.6 s after return. Monday with figures still on their way: does not open from old figures.
- Tapper (Training at once, then Home): nothing opens; the bell carries both, pinned at the top with "New" and in the count (rv-popups/tapper-bell.png). Waiting reward: no sign anywhere, shown with the next finished workout.
- Slow answer 7 s, unseen: held this visit, opens at the next opening. 3 s: opens.
- Merge tries: finish-says-what-you-did and next-reward clean against A11; finishing-touches one import conflict in UnlockSpotlight.tsx (keep useToastOnClose, drop topOverlay: right, nothing else uses it there). finish-says and next-reward conflict with EACH OTHER (App.tsx, FinishedWorkoutPopup, WorkoutLoggerScreen, finishSummary): not A11's.

# review 730 press (2eb3f729) - notes in progress
- FOUND (real touch in Chrome, small page): useStartRefill has one slot (inHand). Bench weight field focused, scroll/slide that starts on a button of Press -> Press takes the slot and clears it; new history then changes bench's rows under the focused field (line 60, row 85). 3 of 3. Script /tmp/claude-0/s/788045084581/scratchpad/rvp-leak.mjs
- button hidden or removed during the press: lets go, follows. ok.
- FOUND consequence: after that scroll, `if (held) return` in hold() also skips onHold(true), so the press on bench's own tick is not protected: 60 on screen at press, 85 recorded, 5 of 5 (control 60, 5 of 5). Script rvp-tick.mjs same folder. Fix: keep a Set of held keys instead of one.
- FOUND in the running app (8463, one run, sets of 25 reps): tick at 50 kg -> popup "Add high rep set?" -> press is over, so the newer history changes the row behind the popup to 85 -> "Add set" saves 85 kg ticked. WorkoutLoggerScreen.tsx:4160 completeSet only sends completed. Script rvp-app.mjs, picture rvp-dialog.png
VERDICT for 2eb3f729: merge after fixes.
1. one slot in useStartRefill (above). Same scroll test passes on 6bee0bef, fails on 2eb3f729. The author's uncommitted edit in wt/first-start-2 (10:40 UTC, a set of keys) passes my test plus both test files. My own patch, equivalent: review-730-press.patch
2. popup of the unusual set: still open, not in that uncommitted edit.
Small: startRefill/hook names and comments; hold() reads `held` of the last draw (theory only).

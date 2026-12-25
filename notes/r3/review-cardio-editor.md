# Review: A15 Editing cardio shows cardio (1a4c00c0 against #733), in progress

Interim verdict: merge after fixes. (Work in progress, findings as found.)

1. should-fix: after the bottom "Save workout" a failed save shows nothing. Error stands above the exercise (WorkoutLoggerScreen.tsx:2335), now over 190 px above the screen at 390x844 (alert y -194..-139; #733: 162..217 and 457..501). Same at 360 and 440. f2.mjs, f2-*.png
2. should-fix (small): text that is no time is saved as its last readable part: "0:90" -> 9 s, "1:60:00" -> 1:06, "7:99" -> 7:09 (CardioSetFields.tsx:38-44). e1.mjs
3. optional: a run's step rate has a field but is missing in the folded set row (cardioEditor.ts:136-139), PR text says "all measurements in it".
4. optional: read-only view (previous/next arrows) also changed: totals show cardio time instead of session length, not in PR text. c1.mjs
Fine so far: length rules in 14 orders, add/delete/undo/swap/strength added and removed, conflict, double tap, no signal, refused.
5. should-fix: "1:05:30" is cut in the 'Min' box of a set row at 320, 344 and touching the edge at 360 (live logger and mixed editor; #733 showed "66"); PR text says no new cut text at those widths. h3.mjs, sh-h3b.png

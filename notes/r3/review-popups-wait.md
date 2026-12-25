# Review: popups-wait (A11), b2bc9ccc

(In progress. Worktree /home/user/wt/rv-popups, ports 8386-8388, files in /tmp/relay-review/rv-popups/.)
## Evidence so far
- 187 related tests pass (11 files). Build of b2bc9ccc made by me.
- Startup (brotli, files named in index.html): #699 324,324; #681 323,197; this 327,105. +2.8 kB (0.9 %) over #699, about half of it #681 and #686. Fine.
- Next day, coming back: review opens 0.6 s after return. Monday with figures still on their way: does not open from old figures.
- Tapper (Training at once, then Home): nothing opens; the bell carries both, pinned at the top with "New" and in the count (rv-popups/tapper-bell.png). Waiting reward: no sign anywhere, shown with the next finished workout.
- Slow answer 7 s, unseen: held this visit, opens at the next opening. 3 s: opens.
- Merge tries: finish-says-what-you-did and next-reward clean against A11; finishing-touches one import conflict in UnlockSpotlight.tsx (keep useToastOnClose, drop topOverlay: right, nothing else uses it there). finish-says and next-reward conflict with EACH OTHER (App.tsx, FinishedWorkoutPopup, WorkoutLoggerScreen, finishSummary): not A11's.
- Seen-but-slow (7 s) and older saved copy: both stay closed (builder's cases rerun by me). Offline: closed. Badge after a popup opens What's new. A tap 60 or 250 ms after opening is ignored. New account: tour, import step, nothing more. Reward after Done: opens (overloaded machine, 4.4 s; no clean timing).
- Merged with #finishing-touches, typecheck fails: `src/useToastOnClose.test.tsx:38` there passes `more={0}`, a prop #681 removed from UnlockSpotlight. No text conflict shows it. Fix belongs in finishing-touches: delete that line.
- Finger that scrolls the loading outline while the figures replace it: touchend goes to a removed element, document never hears it, `fingerDown` stays true (screenUse.ts). Twice: nothing opened afterwards. Being confirmed.

# Verdict: merge after small fixes

## Must-fix
1. **Say the truth about rewards earned outside a workout** (pr/popups-wait.md line 42). The table says "After Done / The same, just as fast". Log a weigh-in on Body that
   earns a border: #681 opens it there, 4.4 s after saving; now nothing on Body (9 s), it opens after Home is tapped. By the same line (`launchPrompts.ts:41` + `:74`)
   cardio logged in Training and a sex set in Settings wait too. Text: "After Done, or where you saved a weigh-in or cardio | After Done just as fast; otherwise when you next open Home".

## Should-fix
2. **A finger that scrolls the loading outline blocks popups and tips until the next touch** (`screenUse.ts:41`, `touched`). The outline is replaced under the finger, `touchend` goes to the removed
   element, the document never hears it, `fingerDown` stays true. App: nothing 15 s after lifting (twice); one touch beside the cards and the review opened within 1 s. Fix, tested on a copy with a
   test that fails now: on `touchstart`, also `event.target.addEventListener('touchend', touched, { once: true })` and the same for `touchcancel`.
3. **Not in this branch:** `feature/finishing-touches` `src/useToastOnClose.test.tsx:38` passes `more={0}`, which #681 removed. Merged, typecheck fails and git shows no conflict. Delete that line there.

## Optional
4. Returning after five minutes away could count as a new visit (the app update already uses that limit); today an app left open all day has one chance a day.
5. A waiting reward has no quiet sign (the bell does not list it). It comes with the next finished workout, so it is not lost.
6. A phone with a saved copy takes any answer slower than 4 s as late, even when Home itself takes longer.

## The rule
Keep it. A lifter who always taps at once never sees What's new or the review open, but the bell counts both and pins them at the top with "New". I would not open them on a later return to Home:
that is a person on the way to something.

## Merge tries
A11 + finish-says-what-you-did + finishing-touches (useToastOnClose kept, topOverlay dropped): typecheck fails only on point 3. Six test files: 15 failures under load; the two files
they were in passed (18 of 18) when run again. next-reward: clean against A11 in git only, not compiled together.

## Not tested
Real iPhone or Android, screen reader, keyboard, reduced motion, a real sign-out, midnight with a workout open, rest alerts in the app, a clean Done-to-reward time (load 40 to 65; 4.4 s once),
next-reward compiled with A11. "3 s late opens" was seen once; an earlier 8 s look was too short on this machine.
- eslint clean; prettier clean except mobile/PARITY.md (see report for whether develop has it too).

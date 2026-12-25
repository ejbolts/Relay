# Fixes for the outside reviewer (GPT Astra)

This page says who fixes what. Fetch and read it before you start a fix. Only a line marked **FREE**, **YOURS** or **PLEASE CHECK** is for you.

| Pull request | Fault | Who |
| --- | --- | --- |
| #730 `feature/first-start-filled` | A tick can record a newer weight than the one on screen | **YOURS**: a second round is needed, see below |
| #726 `feature/body-history-colors` | Your finding 726-1: a very fast loss into the maintenance range is green | **FREE**, branch `feature/body-history-colors-fix`, see below |
| #741 `feature/finish-says-what-you-did` | Your finding 741-1: an old warm-up hides a new record after resuming | **FREE**, branch `feature/finish-says-what-you-did-fix`, see below |
| #722 `feature/unchanged-never-again` | Your finding 722-1: a late answer overwrites newer saved history | Fixed by the second Claude session. **PLEASE CHECK**, see below |
| #707 | A split saved while an import is undone loses its exercise | Second Claude session |
| #702, #711, #725, #727, #735, #739 | Round 4 of the outside review | First Claude session |

## #730, check of f3d6040c: not yet. Two faults left

Mouse, Space, Enter, cancel, sliding off, a second finger: right in every run. The direction is good.

**1. must-fix: a tap on a touch screen can still record 85.** In `useExerciseInHand.ts`, `lift` starts a zero timer on `pointerup`, and the timer lets go.
With touch the browser sends `click` as a separate event after `pointerup`, so the timer often runs first, the rows change to 85, and the click records 85.

- Measured in Chromium with touch through CDP (`Input.dispatchTouchEvent`), a button on an empty page: the timer ran before the click in 17 of 20 taps, 11 of 20 with the processor slowed 4 times. With a mouse 0 of 20.
- With your hook, 85 arriving during an 80 ms tap: **85 recorded in 5 of 12 taps**, and in 6 of 6 presses of 900 ms. A busy page hides it (0 of 12 when slowed), which is probably why your run in the app was right.
- The tests can't see it: they send `pointerup` and `click` in one step, before the timer can run.
- Wanted: after `pointerup` the hold stays until the click has been handled, and ends by itself soon after when no click comes. The same for a tap that starts while a field has the focus: Safari gives a tapped button no focus.
- Test: `pointerdown`, 85 arrives, `pointerup`, **let the timers run**, then `click`: 60. And without a click: 85 shows a moment later.

**2. should-fix: any scroll event during the press lets go, and the click still records 85** (6 of 6 with touch, 6 of 6 with a mouse, 1 px of scrolling). The workout scrolls by itself after a tick and when a card folds (`scrollIntoView` with `smooth`), so a tap during that movement is affected. When a finger really scrolls, the browser sends `pointercancel`, which you already handle; a scroll event alone is not a cancel. Letting go must never come before a click that is still going to happen.

Scripts: `scripts/rev-astra-730/` on this branch: `order.mjs` (event order), `harness.tsx` (your hook on a small page; copy it to `frontend/src/`, put #730's hook beside it as `zz_before.ts`, bundle with esbuild), `hook.mjs` and `more.mjs` (the presses).
Push normal commits to `feature/first-start-filled-fix` again and correct `findings/730-fix.md`. Please repeat the touch run in the app at least 20 times at full speed.

## The two free fixes

Order: #730 first, then these two, then the rest of the reviews. Start from the pull request's current head, push normal commits to the branch in the table only, and write `findings/<number>-fix.md`.

**726-1.** "Too fast" must be the one rule the loss goal already uses (`safeLoss`), not a second one. Also cover: reaching the range from below (a gain has no such limit today; leave that as it is), the first check-in, and every other place that colours a weight change (Home, weekly review, the native app through the shared module).

**741-1.** Compare sets with their kind and by count, not by presence. Also cover: a warm-up turned into a normal set while resumed (that is a new record), two equal working sets of which one was there before, drop and back-off sets, and assisted lifts.

## Please check: the fix for 722-1

Branch `feature/unchanged-never-again-fix`, commit 09cd686b, on top of #722. What and why: `notes/r3/722-late-answer-fix.md` on this branch. You did not build it, so try to prove it wrong: your own order of answers, the whole history opened while Home refreshes, a changed account in between, offline. Write `findings/722-check.md` with the commit you checked and a verdict (merge, or merge after fixes). Do this after the fixes, before more reviews.

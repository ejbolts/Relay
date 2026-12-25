**Merge #688 and #695 first:** this branch contains their commits. Planned as [B2 in the review's change list](https://github.com/ejbolts/Relay/blob/7b6b614e301fbc2939b5164fc62e9af11e0c9c1e/docs/reviews/2026-12-24-app-review/CHANGES.md#b2-quicker-answers-in-a-live-workout).

## What changed and why

In a live workout, every tap redrew the whole app several times and made the browser look at the whole page again. On a slow phone that delays the answer.

- **Fewer redraws:** the app held the state of every save on its way to the server, though it only shows one thing of it: the question when two devices disagree. Now it holds only that. It is also redrawn for the live workout only when something changes that it shows: the counted sets, the name, the day or the type. A typed weight, a rest or a note no longer redraws it.
- **Home rests behind the workout:** its cards no longer measure themselves while the workout covers them.
- **Cheaper style rules:** five rules used `:has()` in a way that made the browser check every card again after any change on the page. Plain rules with the same result replace them.
- **A new day** draws the app again by itself. Before, it relied on one of the redraws that are gone now.

No screen looks or behaves differently. This makes no promise about ticking a set; that is its own change (B10).

## Before and after

From the finger lifting to the answer on the screen. A workout of 8 exercises, an account with a long history, processor slowed 4 times. Old and new took turns, 18 rounds in two runs:

| Tap | Before | Now | Faster in |
| --- | --- | --- | --- |
| Add set | 526 ms (294–761) | 268 ms (200–721) | 16 of 18 rounds |
| Tap a weight | 353 ms (272–508) | 190 ms (108–456) | 17 of 18 rounds |

Median and range. The test machine was busy, which widens the ranges. Ticking a set went from 461 to 404 ms but was faster in only 12 of 18 rounds, so it is not claimed.

How many elements the browser restyles per tap (`sample-regular`, median of 3). This count does not depend on how busy the machine is:

| Tap | Before | Now |
| --- | --- | --- |
| Add set | 2,974 | 1,311 |
| Tap a weight | 2,948 | 897 |
| Tick a set | 2,883 | 832 |

There are no pictures, because nothing looks different.

## How it was checked

- **Home in eight layouts** (two accounts, 390 and 690 px, normal and side by side, every card shown): the new card rules were swapped for the old ones on the same page. No box moved, out of 591 to 702. Taking the rules away moved 34 to 143, so the check would have noticed.
- **A workout type changed on another phone** shows in the logger (name, type and colour) and on Home (name and colour of the day), the same on both builds.
- **The tour and the notifications with pages:** every step and every box is the same on both builds.
- **The ordinary workout** on the new build: start, tick, discard; then start, tick, finish. It is saved, and ticking fills the next set the same way on both builds.
- **An independent reviewer** compared both builds in the running app: changes to the live workout from this phone and another one, a server that refuses saves, answers that come late or never, no connection, closing right after a tick, and a conflict. Nothing was lost or shown differently, and none of 52 boxes on Home differed from a fresh start. They found one fault, fixed here: with the app left open overnight, Home stayed on yesterday after coming back without a connection. It now moves on when you return, or within half a minute, with a test that fails without the fix.
- **Opening Home:** what is loaded before it stays the same (365.1 instead of 365.0 KB, compressed).
- **Tests:** 4 new ones: what redraws the app, a save on its way, what a covered screen is told, and the mark the tour sets. "Keeps retrying a failed sync" now runs with a sync that really fails. The 44 test files that read the live workout pass; one test in them (`AppExerciseSwap`, "asks every time") is stopped by its own 30-second limit on this busy machine and passes with a longer one. After the last change 186 of the closest tests ran again and pass, as do types, lint and the build.

**To try it:** slow the processor down four times in the browser's developer tools, start a workout with eight exercises, add sets and tap weights.

## Risks

- If a later change shows something else of the live workout outside the logger, it must be added to `shownOf` in `frontend/src/useLiveMuscleSets.ts`. Otherwise it shows late. The test names what is covered today.
- The sync hook no longer returns its status and last error. Nothing used them, in this branch or in any other open one.
- The review's plan also wanted to read the saved draft only once. That is left out: a read takes 0.1 ms for eight exercises, and one shared copy could be changed by accident.

## Android and iOS

Not affected: the native app draws its screens its own way, and no shared rule changed.

Platforms: web

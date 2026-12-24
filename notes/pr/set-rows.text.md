Can be merged on its own, in any order. Planned as A3 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

Ticking a set is the most used action in Relay, and most controls around it were smaller than a thumb.

- **Every control in a set row is at least 44 px**, both ways.
- **− 2.5 and + 2.5** (5 lb in pounds) in an open set change the weight without typing. They take the place of the rest menu only when the line below already shows that rest.
- **A double tap logs one set.** Its second half used to untick the set again or, in a superset, tick a set nobody had lifted.
- **Nothing moves under your thumb** when you tick a closed set. The bodyweight line stands once, under the sets: "Heaviest 82.5 kg · 0.99× BW (83.3 kg)".
- **Done and to do differ at a glance:** ticked sets are tinted, sets still to do are plain.
- **Exercise names have more room**, because the plate button moved to the row of column names.

## Before and after

At 320 px, "101.25 kg" and "100" ran into each other. Before and after:

## Pictures

13 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/set-rows`, which shows them with this text.

## How it was checked

- An independent reviewer built it beside `develop` and found the superset double tap and a cut focus ring. Both are fixed. With the reviewer's own script, a double tap in a superset ended wrong in 6 of 10 tries before the fix and in 0 of 10 after it.
- Three sets ticked 180 ms apart all count, also when the phone answers seconds late. Keys and screen readers are never held back.
- Not slower: a tick shows after 448 ms against 434 ms on `develop`, in ranges that overlap widely; the processor time is the same (busy test machine with a slowed processor).
- 320 to 440 px in steps of 10, 690 and 1,440 px, text at 150% and 200%, kilograms and pounds, five looks, every kind of set.
- Related tests, typecheck, lint and build.

**To try it:** start a workout and tap a tick twice quickly. Then tap the next weight, + 2.5 and the tick.

## Risks

- A card with four sets is 42 to 69 px taller, mostly because the rest lines grew from 30 to 44 px.
- Unticking on purpose within half a second of ticking is ignored.
- With a record badge, weight and badge share one row, so each is less than 44 px high.
- On a folded card the plates take one more tap: open the card first.
- An open set still folds when you tick it, so the rows below move up then, as before.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rules are in shared modules (`setTickGuard.ts`, `weightSteps.ts`, `setNames`, `heaviestSetLine`) that the native app does not use yet. There, time the guard with the press event's own timestamp, and use 48 dp rows with a light haptic on the tick.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

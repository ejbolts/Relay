Can be merged on its own, in any order. Planned as [A3 in the review's change list](https://github.com/ejbolts/Relay/blob/2b5597e15d62be5412617f20ffafdbb00ec71751/docs/reviews/2026-12-24-app-review/CHANGES.md#a3-a-set-row-you-can-hit).

## What changed and why

Ticking a set is the most used action in Relay, and most controls around it were smaller than a thumb.

- **Every control in a set row is at least 44 px**, both ways.
- **A double tap logs one set.** Its second half used to untick the set again or, in a superset, tick a set nobody had lifted.
- **Nothing moves under your thumb** when you tick a closed set. The bodyweight line stands once, under the sets: "Heaviest 82.5 kg · 0.99× BW (83.3 kg)".
- **Done and to do differ at a glance:** ticked sets are tinted, sets still to do are plain.
- **Exercise names have more room**, because the plate button moved to the row of column names.

## Before and after

![After: three sets logged with one thumb; the double tap on set 1 logs it once](https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-three-sets-one-thumb-after-360x780.gif)

| | Before | After |
| --- | --- | --- |
| 360 x 780 | <img width="250" alt="Before: small controls, sets still to do are green too" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-before-360x780.jpg"> | <img width="250" alt="After: larger controls, only ticked sets are green" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-after-360x780.jpg"> |
| Open set | <img width="250" alt="Before: an open set with a rest menu" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-open-set-before-360x780.jpg"> | <img width="250" alt="After: an open set with its rest menu and Delete in one line, in larger controls" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-open-set-after-360x780.jpg"> |
| 390 x 844 | <img width="250" alt="Before at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-after-390x844.jpg"> |
| 440 x 956 | <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-after-440x956.jpg"> |
| Dark | <img width="250" alt="Before in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-before-dark-390x844.jpg"> | <img width="250" alt="After in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-sets-after-dark-390x844.jpg"> |

At 320 px, "101.25 kg" and "100" ran into each other. Before and after:

| Before | After |
| --- | --- |
| <img width="250" alt="Before at 320 pixels: the numbers overlap" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-narrow-before-320.jpg"> | <img width="250" alt="After at 320 pixels: the numbers are apart" src="https://raw.githubusercontent.com/ejbolts/Relay/39eb2fc45c297c98f5030bcf0535c55cc066fdae/app-review-2026-12-24/set-rows/workout-logger-narrow-after-320.jpg"> |

## How it was checked

- An independent reviewer built it beside `develop` and found the superset double tap and a cut focus ring. Both are fixed. With the reviewer's own script, a double tap in a superset ended wrong in 6 of 10 tries before the fix and in 0 of 10 after it.
- Three sets ticked 180 ms apart all count, also when the phone answers seconds late. Keys and screen readers are never held back.
- Not slower: a tick shows after 448 ms against 434 ms on `develop`, in ranges that overlap widely; the processor time is the same (busy test machine with a slowed processor).
- 320 to 440 px in steps of 10, 690 and 1,440 px, text at 150% and 200%, kilograms and pounds, five looks, every kind of set.
- Related tests, typecheck, lint and build.
- The first version also had "− 2.5" and "+ 2.5" buttons in an open set. They were taken out at the owner's request, after the review and the speed measurement. The rest menu is back in their place.

**To try it:** start a workout and tap a tick twice quickly: the set stays logged. Then group two exercises as a superset and do the same.

## Risks

- A card with four sets is 42 to 69 px taller, mostly because the rest lines grew from 30 to 44 px.
- Unticking on purpose within half a second of ticking is ignored.
- With a record badge, weight and badge share one row, so each is less than 44 px high.
- On a folded card the plates take one more tap: open the card first.
- An open set still folds when you tick it, so the rows below move up then, as before.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rules are in shared modules (`setTickGuard.ts`, `setNames`, `heaviestSetLine`) that the native app does not use yet. There, time the guard with the press event's own timestamp, and use 48 dp rows with a light haptic on the tick.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

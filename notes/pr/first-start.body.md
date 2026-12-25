**Merge #684 first:** this branch contains its commits. No server change and no migration. Planned as [D19 in the review's change list](https://github.com/ejbolts/Relay/blob/aab9dc65e25fc53a973e59713366a0bb08f3db70/docs/reviews/2026-12-24-app-review/CHANGES.md#d19-the-first-start-on-a-new-device-is-filled-in).

## What changed and why

On a slow connection, a planned workout could start with empty rows under a line that says "stay at 185 lb".

- **Cause:** when the server needs more than 4 seconds, Relay shows the copy saved on the device. After training on another device, that copy lacks the newest workout. The rows were filled once from it, but the line above them followed the newer history a few seconds later.
- **Now** the rows follow too. When the newer history arrives, every exercise you have not touched yet gets last time's weights, reps and number of sets.
- **What you changed stays:** an exercise with a typed, ticked, added or removed set is left alone. So is one you swapped or added yourself.
- **Nothing changes under your finger:** while a field of an exercise is in use, one of its buttons is pressed or its question about an unusual set is open, that exercise waits, its rows and the line above them alike. A tap is finished first, so ticking a set logs the numbers you saw. Then the rows fill in; when a press slides off its button, that takes half a second.
- The rule is in `frontend/src/startRefill.ts`, without browser code, so the native app can use it later. The waiting is in `frontend/src/useExerciseInHand.ts`.

## Before and after

| Before: a line, but empty rows | After: the rows fill in |
| --- | --- |
| <img width="250" alt="Before: three empty rows under a suggested weight" src="https://raw.githubusercontent.com/ejbolts/Relay/0c4dce23a913cd621e79331dc33e15ba747cf17a/app-review-2026-12-24/first-start/before-390x844-light.jpg"> | <img width="250" alt="After: three rows of 185 lb with 12, 12 and 8 reps" src="https://raw.githubusercontent.com/ejbolts/Relay/0c4dce23a913cd621e79331dc33e15ba747cf17a/app-review-2026-12-24/first-start/after-390x844-light.jpg"> |

The suggested weight differs because #684, which is included here, corrects it from 190 to 185 lb.

The next pair shows the late answer arriving while the weight field is in use.

| First version: 61 lands in the tapped field | Now: the field in use waits |
| --- | --- |
| <img width="250" alt="First version: the tapped weight field fills with 61 by itself" src="https://raw.githubusercontent.com/ejbolts/Relay/0c4dce23a913cd621e79331dc33e15ba747cf17a/app-review-2026-12-24/first-start/tapped-before-390x844-light.jpg"> | <img width="250" alt="Now: the tapped weight field stays empty" src="https://raw.githubusercontent.com/ejbolts/Relay/0c4dce23a913cd621e79331dc33e15ba747cf17a/app-review-2026-12-24/first-start/tapped-after-390x844-light.jpg"> |

| 360 px wide | 440 px wide, dark |
| --- | --- |
| <img width="250" alt="Filled-in rows at 360 pixels wide" src="https://raw.githubusercontent.com/ejbolts/Relay/0c4dce23a913cd621e79331dc33e15ba747cf17a/app-review-2026-12-24/first-start/after-360x780-light.jpg"> | <img width="250" alt="Filled-in rows at 440 pixels wide in dark mode" src="https://raw.githubusercontent.com/ejbolts/Relay/0c4dce23a913cd621e79331dc33e15ba747cf17a/app-review-2026-12-24/first-start/after-440x956-dark.jpg"> |

## How it was checked

An independent review of the first version found one serious fault, which is fixed here. It then re-checked the fixed version in the running app and recommends merging: typed numbers won every time, and a plan changed on another device left the running workout alone.

| Field tapped, then the late list arrives | Typed | First version | Now |
| --- | --- | --- | --- |
| Weight, empty | 70 | 6170 | 70 |
| Weight, 50 filled in | 70 | 6170 | 70 |
| Reps, empty | 12 | 912 | 12 |

The first version's numbers for the filled weight and for reps are the reviewer's. All numbers under "Now" were read in the browser.

- **By the reviewer, on the first version:** on five sample accounts the first start ended equal to a second one (rows, line and the whole saved draft). A typed weight stayed while the other exercises filled in. After 20 seconds without an answer, after offline and online again, and with the logger minimised, the rows filled in later. Two quick taps on Start gave one workout.
- **Speed, by the reviewer:** no difference shown. Starting with the list held back took 1.5 s before and 1.4 s with this change (medians of 7, ranges 0.9–3.6 and 0.9–4.6 s). Filling in again costs about 1 ms with 2,000 workouts.
- **In the browser, on the fixed version:** with the list held back at 390x844, a tapped weight kept its value and its line while the next exercise filled in; typing 70 gave 70 (from an empty and a filled row). Typing 12 in an empty reps field gave 12. Left without typing, rows and line changed together, also after moving on to another field. Ticking set 1 straight from the weight field logged the 50 x 9 that was on the screen.
- **First start against a second one, in the browser:** equal rows and lines with a saved machine, in a deload week, at 360 and at 440 px (dark). With an exercise swapped or removed in the plan on another device, the running workout keeps the exercises it started with and fills them in; the next start uses the new plan.
- **The ordinary case, nothing held back:** start, tick, discard; then start, tick, finish. The saved workout has the rows that were on the screen.
- **Pressing a set while the newer list arrives:** an outside review found that the first tap on a set could save a newer weight than the one on the screen. In the running app, with real touches in Chromium at 390x844, the weight on the screen was saved 20 of 20 times now. Mouse, keyboard, a long press, a scroll during the press and the question about an unusual set give the same result. Not checked: Safari, a real phone and a screen reader.
- **Tests:** 34 new ones, among them weight and reps, empty and filled in, left alone and typed. They also run in React's strict mode, where every update runs twice. 288 related tests pass, one of them only with a longer time limit on the busy test machine, as do types, lint and the build.

**To try it:** log a workout on one device. On a second device where you were signed in before, slow the connection down in the browser's developer tools, open Relay and press Start workout.

## Risks

- Rows can change a few seconds after the start, but only in an exercise nobody has touched or is using.
- An exercise where you typed one value keeps its other empty rows.
- If the page is reloaded before the newer history arrives, the rows stay as they were.
- **Start can still wait for the whole answer when the device has no saved copy of the workouts yet**, that is before its first full opening has finished. With the list held back for 25 s, 12 of 12 such starts waited 24 to 33 s under "Getting your latest training…". With a saved copy, 0 of 12 did: they waited 2.4 to 6.7 s on a busy test machine. This was so before. Starting without any history would be a larger change, so it is left as it is.
- With the same workout open on a second device, untouched rows can stay as they were, and a set ticked there just before the rows fill in can take the newer weight. Today the same can happen when one device changes a weight while the other ticks the set.
- On a slow connection the suggested day itself can still come from the older copy. This was so before and is not changed here.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app fills its rows once in the same way (read in the code, not tried there). This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

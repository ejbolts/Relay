**Merge #684 first:** this branch contains its commits. Planned as D19 in the review's change list.

## What changed and why

On a slow connection, a planned workout could start with empty rows under a line that says "stay at 185 lb".

- **Cause:** when the server needs more than 4 seconds, Relay shows the copy saved on the device. After training on another device, that copy lacks the newest workout. The rows were filled once from it, but the line above them followed the newer history a few seconds later.
- **Now** the rows follow too. When the newer history arrives, every exercise you have not touched yet gets last time's weights, reps and number of sets.
- **What you changed stays:** an exercise with a typed, ticked, added or removed set is left alone. So is one you swapped or added yourself.
- **Nothing changes under your finger:** while a field of an exercise is in use, that exercise waits, its rows and the line above them alike. When you leave it without typing, both fill in together. A tap that leaves the field is finished first, so ticking a set logs the numbers you saw.
- The rule is in `frontend/src/startRefill.ts`, without browser code, so the native app can use it later. The waiting is in `frontend/src/useExerciseInHand.ts`.

## Before and after

| Before: a line, but empty rows | After: the rows fill in |
| --- | --- |
| {{img:/tmp/relay-review/media/first-start/before-390x844-light.png|Before: three empty rows under a suggested weight}} | {{img:/tmp/relay-review/media/first-start/after-390x844-light.png|After: three rows of 185 lb with 12, 12 and 8 reps}} |

The suggested weight differs because #684, which is included here, corrects it from 190 to 185 lb.

## How it was checked

An independent review of the first version found one serious fault, which is fixed here. It did not re-check the fix.

| Field tapped, then the late list arrives | Typed | First version | Now |
| --- | --- | --- | --- |
| Weight, empty | 70 | 6170 | 70 |
| Weight, 50 filled in | 70 | 6170 | 70 |
| Reps, empty | 12 | 912 | 12 (app test; not yet repeated in the browser) |

- **By the reviewer, on the first version:** on five sample accounts the first start ended equal to a second one (rows, line and the whole saved draft). A typed weight stayed while the other exercises filled in. After 20 seconds without an answer, after offline and online again, and with the logger minimised, the rows filled in later. Two quick taps on Start gave one workout.
- **Speed, by the reviewer:** no difference shown. Starting with the list held back took 1.5 s before and 1.4 s with this change (medians of 7, ranges 0.9–3.6 and 0.9–4.6 s). Filling in again costs about 1 ms with 2,000 workouts.
- **In the browser, on the fixed version:** with the list held back at 390x844, a tapped weight kept its value and its line while the next exercise filled in; typing 70 gave 70 (from an empty and a filled row). Left without typing, rows and line changed together. Ticking set 1 straight from the weight field logged the 50 x 9 that was on the screen.
- **Tests:** 22 new ones, among them weight and reps, empty and filled in, left alone and typed. They also run in React's strict mode, where every update runs twice. 288 related tests pass, one of them only with a longer time limit on the busy test machine, as do types, lint and the build.

**To try it:** log a workout on one device. On a second device where you were signed in before, slow the connection down in the browser's developer tools, open Relay and press Start workout.

## Risks

- Rows can change a few seconds after the start, but only in an exercise nobody has touched or is using.
- An exercise where you typed one value keeps its other empty rows.
- If the page is reloaded before the newer history arrives, the rows stay as they were.
- On a slow connection the suggested day itself can still come from the older copy. This was so before and is not changed here.

## Android and iOS

The native app fills its rows once in the same way (read in the code, not tried there). This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

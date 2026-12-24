**Merge #684 first:** this branch contains its commits. Planned as D19 in the review's change list.

## What changed and why

On a slow connection, a planned workout could start with empty rows under a line that says "stay at 185 lb".

- **Cause:** when the server needs more than 4 seconds, Relay shows the copy saved on the device. After training on another device, that copy lacks the newest workout. The rows were filled once from it, but the line above them followed the newer history a few seconds later.
- **Now** the rows follow too. When the newer history arrives, every exercise you have not touched yet gets last time's weights, reps and number of sets.
- **What you changed stays:** an exercise with a typed, ticked, added or removed set is left alone. So is one you swapped or added yourself.
- The rule is in `frontend/src/startRefill.ts`, without browser code, so the native app can use it later.

## Before and after

| Before: a line, but empty rows | After: the rows fill in |
| --- | --- |
| {{img:/tmp/relay-review/media/first-start/before-390x844-light.png|Before: three empty rows under a suggested weight}} | {{img:/tmp/relay-review/media/first-start/after-390x844-light.png|After: three rows of 185 lb with 12, 12 and 8 reps}} |

The suggested weight differs because #684, which is included here, corrects it from 190 to 185 lb.

## How it was checked

- In the browser, with the list held back 4.5 seconds: empty rows before, 185 lb for 12, 12 and 8 after. A weight typed before the list arrived stayed. An ordinary start, ticking all sets and finishing still work.
- 7 new tests. The one that opens the whole app failed before the fix with exactly this fault.
- Types, lint, build and the related existing tests pass, also together with #684, #695, #696, #700 and #703. One existing test has a limit of 30 seconds and ran out of time on the busy test machine. With a longer limit it passes, and takes as long as without this change (182 and 194 seconds there).

**To try it:** log a workout on one device. On a second device where you were signed in before, slow the connection down in the browser's developer tools, open Relay and press Start workout.

## Risks

- Rows can change a few seconds after the start, but only while nobody has touched that exercise.
- An exercise where you typed one value keeps its other empty rows.
- If the page is reloaded before the newer history arrives, the rows stay as they were.
- On a slow connection the suggested day itself can still come from the older copy. This was so before and is not changed here.

## Android and iOS

The native app fills its rows once in the same way (read in the code, not tried there). This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

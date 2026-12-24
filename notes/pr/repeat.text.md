Can be merged on its own, in any order. If #676 is merged first, only `docs/RELEASE-NOTES.md` needs a hand: keep both parts, pictures first. Planned as C9 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

The phone app can repeat a past workout. The web had the rule but no button for it.

- **Repeat workout** in an opened past session starts it again today: the same exercises, order, supersets and workout type, with your latest sets filled in and nothing ticked.
- **While a workout is running** the button opens that one instead, so nothing is replaced.
- **Supersets are kept** now also when Up next starts from your last workout. A planned split day still starts as planned.
- **Merged exercises:** two exercises that were merged into one since then start once, with the sets of both. Before, a workout started from such a session could not be saved. This part is shared code, so Up next and the phone app get it too.

The sets come from each exercise's latest session, which can be newer than the one you repeat. The line under the button says so.

## In use

## Before and after

**Up next after a workout with a superset: the pair used to come apart**

**The workout it starts, and the button while a workout is running**

## Pictures

13 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/repeat`, which shows them with this text.

## How it was checked

- An independent reviewer compared 4,000 random histories and 3,462 type changes between the old and the new code: sets and order are the same, and no superset is left with one exercise.
- They asked for two corrections, the workout type and the merged exercises. Both are made and were tried in the app, through to the saved workout.
- Two phones, one offline: repeating never replaced a running workout.
- 320 to 440 px wide, text at 100 to 200%, light and dark: the button is at least 44 px high and nothing wraps badly.
- 75 related tests, typecheck, lint, build and the native app's typecheck.

**To try it:** Training > Sessions, open a session with a superset, then Repeat workout.

## Risks

- No server or stored-data change.
- The workout's name and notes are not carried over, as in the phone app.
- A session with more exercises than the server allows (20 by default) can be repeated, but not saved until some are removed.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the merged-exercise fix reaches the app through shared code. The app could also keep supersets and the workout type with the same functions (`withTemplateSupersets`, `startUnderSavedType`), and show the same line under its button.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

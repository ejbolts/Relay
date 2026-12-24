**Merge #696 first:** this uses its way of reading everything from one moment of the database. #684 goes before or together with this one. Planned as [C9 in the review's change list](https://github.com/ejbolts/Relay/blob/14659a9c1beeede82a0419c250ad6f25b158c779/docs/reviews/2026-12-24-app-review/CHANGES.md#c9-repeat-a-past-workout).

## What changed and why

The phone app can repeat a past workout. The web had the rule but no button for it.

- **Repeat workout** in an opened past session starts it again today: the same exercises, order, supersets and workout type, with your latest sets filled in and nothing ticked.
- **While a workout is running** the button opens that one instead, so nothing is replaced.
- **Supersets are kept** now also when Up next starts from your last workout. A planned split day still starts as planned.
- **Merged exercises:** two exercises that were merged into one since then start once, with the sets of both. Before, a workout started from such a session could not be saved. This part is shared code, so Up next and the phone app get it too. It also holds for sessions from before the loaded months.
- **If older history can't be read,** the web waits up to about 5 seconds, then starts with the session's own sets and says that newer ones could not be checked. Meanwhile the button itself says "Starting…", and a second tap does nothing.

The sets come from each exercise's latest session, which can be newer than the one you repeat. The line under the button says so.

## In use

![Opening a past session, choosing Repeat workout and landing in the new workout](https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-repeat-workout-330x715.gif)

## Before and after

| Before | After |
| --- | --- |
| <img width="250" alt="Before: an opened past session, 360 x 780" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-before-360x780.jpg"> | <img width="250" alt="After: an opened past session, 360 x 780" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-after-360x780.jpg"> |
| <img width="250" alt="Before: an opened past session, 390 x 844" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-before-390x844.jpg"> | <img width="250" alt="After: an opened past session, 390 x 844" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-after-390x844.jpg"> |
| <img width="250" alt="Before: an opened past session, 440 x 956" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-before-440x956.jpg"> | <img width="250" alt="After: an opened past session, 440 x 956" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-after-440x956.jpg"> |
| <img width="250" alt="Before: an opened past session, dark mode" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-before-dark-390x844.jpg"> | <img width="250" alt="After: an opened past session, dark mode" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-after-dark-390x844.jpg"> |

**Up next after a workout with a superset: the pair used to come apart**

| Before | After |
| --- | --- |
| <img width="250" alt="Before: the workout Up next starts after a superset" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/logger-repeat-superset-before-390x844.jpg"> | <img width="250" alt="After: the workout Up next starts after a superset" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/logger-repeat-superset-after-390x844.jpg"> |

**The workout it starts, and the button while a workout is running**

| Started | While a workout is running |
| --- | --- |
| <img width="250" alt="The workout started by Repeat workout" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/logger-repeat-started-after-390x844.jpg"> | <img width="250" alt="Open current workout in place of Repeat workout" src="https://raw.githubusercontent.com/ejbolts/Relay/597709d19a0cbbae56c20696f156bcf92af253c7/app-review-2026-12-24/repeat/training-sessions-repeat-live-after-390x844.jpg"> |

## How it was checked

- An independent reviewer compared 4,000 random histories and 3,462 type changes between the old and the new code: sets and order are the same, and no superset is left with one exercise.
- They asked for two corrections, the workout type and the merged exercises. Both are made and were tried in the app, through to the saved workout.
- Two phones, one offline: repeating never replaced a running workout.
- An outside review found that a session could come without its sets when another device saved at the same moment, and that only the first of two merged exercises kept its sets. Both are fixed, with tests that failed before.
- A joint test with #684, #695, #696 and #703 in a real browser: find an old session, repeat it, log it, finish it. All 10 sets were saved with their own weight and reps, at three sizes, offline and on a slow line. It led to three small corrections here: the button shows the wait, the target line names the weight that is filled in, and older history of an exercise only logged as warm-ups is read in 0.5 seconds of processor time instead of 4.4.
- 320 to 440 px wide, text at 100 to 200%, light and dark: the button is at least 44 px high and nothing wraps badly.
- 75 related tests, typecheck, lint, build and the native app's typecheck.

**To try it:** Training > Sessions, open a session with a superset, then Repeat workout.

## Risks

- The server's answer for older history gains two optional fields and includes every movement of an exercise's latest workout. Nothing is removed, so installed apps keep working. No stored data changes.
- That answer is read from one moment of the database, so an edit on another device can't leave a workout without sets in it.
- The workout's name and notes are not carried over, as in the phone app.
- A session with more exercises than the server allows (20 by default) can be repeated, but not saved until some are removed.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the merged-exercise fix reaches the app through shared code. The app could also keep supersets and the workout type with the same functions (`withTemplateSupersets`, `startUnderSavedType`), and show the same line under its button.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

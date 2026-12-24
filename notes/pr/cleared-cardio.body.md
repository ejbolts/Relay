**Merge #708 and then #710 first.** This branch contains their commits. Planned as [D6 in the review's change list](https://github.com/ejbolts/Relay/blob/f6268e5a04c562b16ff46af40a93a7c5b45df17b/docs/reviews/2026-12-24-app-review/CHANGES.md#d6-cleared-cardio-numbers-stay-cleared).

## What changed and why

If you typed 3,000 kcal by mistake and then emptied the field in the workout, the workout was right, but **Cardio, Home and your week still counted 3,000 kcal**. The same happened with heart rate, which also decides the session's zone. This fault is in the live app.

- **Calories and heart rate you clear in a workout are now gone from the cardio session and every total.** With several sets, the session has what is left.
- Clearing them on the cardio session still clears them in the workout, as before.
- **Totals that came with an import stay**, because the workout never had them. They go when you clear them on the session.

## Before and after

The same run, after its calories and heart rate were emptied in the workout (390 x 844):

| Before | After |
| --- | --- |
| <img width="250" alt="Before: the week still counts 3,218 kcal" src="https://raw.githubusercontent.com/ejbolts/Relay/ab53f395df59533ab75752f8008d619cf5c5f811/app-review-2026-12-24/cleared-cardio/training-cardio-week-before-390x844.jpg"> | <img width="250" alt="After: the week counts 218 kcal" src="https://raw.githubusercontent.com/ejbolts/Relay/ab53f395df59533ab75752f8008d619cf5c5f811/app-review-2026-12-24/cleared-cardio/training-cardio-week-after-390x844.jpg"> |
| <img width="250" alt="Before: the session still has 3,000 kcal and 240 bpm" src="https://raw.githubusercontent.com/ejbolts/Relay/ab53f395df59533ab75752f8008d619cf5c5f811/app-review-2026-12-24/cleared-cardio/training-session-cleared-before-390x844.jpg"> | <img width="250" alt="After: calories not logged" src="https://raw.githubusercontent.com/ejbolts/Relay/ab53f395df59533ab75752f8008d619cf5c5f811/app-review-2026-12-24/cleared-cardio/training-session-cleared-after-390x844.jpg"> |

The layout did not change, so there are no pictures at other sizes.

## How it was checked

- Tests for clearing in the workout and on the session, one of several sets, imported totals, two exercises, an older editor on another device, apps that don't send the fields, and the rebuild after an update. Six of the ten fail without the change; the others protect what must stay.
- In the running app with sample data: before, the week still showed 3,218 kcal after clearing; now 218, right after the save.
- An independent reviewer repeated this with an import and its undo, a backup and its restore, a resumed workout and refused saves, and found nothing to fix. No border or badge reads calories, heart rate or zones.

**To try it:** log a run with calories, finish it, edit the workout and empty the calories. Then open the run's page in Training > Exercises.

## Risks

Low. Nothing stored changes by itself. A number that was left behind *before* this update stays until you clear it with **Edit metrics**, because it often can't be told apart from a real one and a wrong guess would delete real numbers.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ empty the calories of a finished run and open its page. The app sends empty fields the same way, and the server does the rest.

Platforms: both

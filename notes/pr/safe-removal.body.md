Can be merged on its own, in any order. Planned as [A1 in the review's change list](https://github.com/ejbolts/Relay/blob/d7ca4368badad348269847340978491c28255a25/docs/reviews/2026-12-24-app-review/CHANGES.md#a1-removing-an-exercise-never-loses-training).

## What changed and why

**A workout that could not be saved.** Taking one exercise out of a superset pair left a superset of one. "Finish" showed "Workout finished", and then the server refused the whole workout, every time you tried again. A superset left with one exercise now ends, on the phone and on the server, so workouts from installed apps save too.

**A tap that deleted training.** "Remove exercise" deleted an exercise with its logged sets without a question. Now:

- An exercise with logged sets asks first. Every removal offers Undo for 5 seconds.
- Undo puts back only that exercise and keeps every set ticked since. The same goes for Undo after a swap, which used to put the whole old list back.

**A lost answer on a weak connection.** When a save arrived but its answer did not, the phone took its own save for another phone's edit and could drop an undone removal. It now recognises its own save.

## Before and after

| Before: a superset of one, which cannot be saved | After: the pair ends, with Undo | After Undo: both exercises and the ticked sets are back |
| --- | --- | --- |
| <img width="250" alt="Before: Romanian Deadlift alone in a superset" src="https://raw.githubusercontent.com/ejbolts/Relay/2c1f156491416f9cb2a5710633913ec59fe31417/app-review-2026-12-24/safe-removal/logger-removed-before-390x844.jpg"> | <img width="250" alt="After: the superset has ended and a message offers Undo" src="https://raw.githubusercontent.com/ejbolts/Relay/2c1f156491416f9cb2a5710633913ec59fe31417/app-review-2026-12-24/safe-removal/logger-removed-after-390x844.jpg"> | <img width="250" alt="After Undo: Back Squat is back with its ticked sets" src="https://raw.githubusercontent.com/ejbolts/Relay/2c1f156491416f9cb2a5710633913ec59fe31417/app-review-2026-12-24/safe-removal/logger-undone-after-390x844.jpg"> |

The question, only when sets were logged:

| 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- |
| <img width="250" alt="Remove Back Squat? at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/2c1f156491416f9cb2a5710633913ec59fe31417/app-review-2026-12-24/safe-removal/logger-remove-question-after-360x780.jpg"> | <img width="250" alt="Remove Back Squat? at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/2c1f156491416f9cb2a5710633913ec59fe31417/app-review-2026-12-24/safe-removal/logger-remove-question-after-390x844.jpg"> | <img width="250" alt="Remove Back Squat? at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/2c1f156491416f9cb2a5710633913ec59fe31417/app-review-2026-12-24/safe-removal/logger-remove-question-after-440x956.jpg"> |

## How it was checked

This touches the code that keeps logged training safe, so an independent reviewer looked at it twice:

- **About 11,400 random runs** of the old and the new code with lost answers, late saves, reloads, finishing, discarding and a second phone. With two phones the new code lost something without a word in 9 runs, the old one in 24, and all 9 are lost by the old code too. With one phone it was 0 against 36, and 2 against 32 when saves arrive late. In one of those 2 the old code asked which version to keep. No set or workout was doubled.
- **60,000 random orders** of removing, adding, ticking and undoing: no logged set lost, changed or doubled.
- On a good connection it sends exactly the same requests as before.
- In the running app: online, offline, with a lost answer, with two phones, and when editing an old workout.
- Related web, server and native tests pass. Two test helpers changed: a phone that was meant to be offline now is, and a sample workout no longer holds a superset of one. Their checks are unchanged.

**To try it:** start a workout, group two exercises, tick a set, remove one from its menu and press Undo. Remove it again and finish.

## Risks

- After a save without an answer the phone reads the server once before it sends again. Finishing can then wait for a read and a save, up to 10 seconds each, instead of one.
- Every message at the bottom of the app now stays at least a second after a press ends.
- Undo after you have added the same exercise again keeps the sets of both, but can drop the old row's note.
- As before this change: signing out before a pending save has gone through clears the workout from the phone without a warning. That deserves a change of its own.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the shared fixes for lost answers, finishing and reopening reach the native app. Its own Undo still puts the whole list back; that gap is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

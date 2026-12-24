Can be merged on its own, in any order. Planned as [A1 in the review's change list](https://github.com/ejbolts/Relay/blob/ab9fcc89e817505fa43b9235202f499bde9a7452/docs/reviews/2026-12-24-app-review/CHANGES.md#a1-removing-an-exercise-never-loses-training).

## What changed and why

**A workout that could not be saved.** Taking one exercise out of a superset pair left a superset of one. "Finish" showed "Workout finished", and then the server refused the whole workout, every time you tried again. A superset left with one exercise now ends, on the phone and on the server, so workouts from installed apps save too.

**A tap that deleted training.** "Remove exercise" deleted an exercise with its logged sets without a question. Now:

- An exercise with logged sets asks first. Every removal offers Undo for 5 seconds.
- Undo puts back only that exercise and keeps every set ticked since. The same goes for Undo after a swap, which used to put the whole old list back.

**A lost answer on a weak connection.** When a save arrived but its answer did not, the phone took its own save for another phone's edit and could drop an undone removal. It now recognises its own save. The same fault showed a false "Workout sync conflict" when the app was reloaded right after starting a workout; that is gone too.

**This also holds when another phone saved in between.** The server now remembers which saves arrived. If it can't tell, Relay asks which version to keep instead of dropping a set.

## Before and after

| Before: a superset of one, which cannot be saved | After: the pair ends, with Undo | After Undo: both exercises and the ticked sets are back |
| --- | --- | --- |
| <img width="250" alt="Before: Romanian Deadlift alone in a superset" src="https://raw.githubusercontent.com/ejbolts/Relay/aabf66bcf4841391de463325666cef6f14c4bc54/app-review-2026-12-24/safe-removal/logger-removed-before-390x844.jpg"> | <img width="250" alt="After: the superset has ended and a message offers Undo" src="https://raw.githubusercontent.com/ejbolts/Relay/aabf66bcf4841391de463325666cef6f14c4bc54/app-review-2026-12-24/safe-removal/logger-removed-after-390x844.jpg"> | <img width="250" alt="After Undo: Back Squat is back with its ticked sets" src="https://raw.githubusercontent.com/ejbolts/Relay/aabf66bcf4841391de463325666cef6f14c4bc54/app-review-2026-12-24/safe-removal/logger-undone-after-390x844.jpg"> |

The question, only when sets were logged:

| 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- |
| <img width="250" alt="Remove Back Squat? at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/aabf66bcf4841391de463325666cef6f14c4bc54/app-review-2026-12-24/safe-removal/logger-remove-question-after-360x780.jpg"> | <img width="250" alt="Remove Back Squat? at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/aabf66bcf4841391de463325666cef6f14c4bc54/app-review-2026-12-24/safe-removal/logger-remove-question-after-390x844.jpg"> | <img width="250" alt="Remove Back Squat? at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/aabf66bcf4841391de463325666cef6f14c4bc54/app-review-2026-12-24/safe-removal/logger-remove-question-after-440x956.jpg"> |

## How it was checked

This touches the code that keeps logged training safe, so it was reviewed independently several times:

- **A reviewer's test found logged sets lost** when an answer was lost and a second phone saved in between (`expected ['curl 12,10', 'press 5'] to include 'squat 8,8'`). That test is now part of the change and passes.
- **Generated sequences** on one to three phones with lost answers, lost saves, reopening, Undo, starting, discarding and finishing: 12,000 for a current and 12,000 for an older server, without a silent loss. The code before this fix lost or brought back something in 725 of 6,000. A shorter run is part of the test suite, and 400 more sequences ran against the real server.
- **An independent reviewer** went through it again: of 1,728 orders of discarding a workout, none brings it back (156 did in an earlier version of this branch). On one phone, 32,000 orders lost nothing.
- **60,000 random orders** of removing, adding, ticking and undoing: no logged set lost, changed or doubled.
- On a good connection it sends the same number of requests as before. A save stays at 17 to 51 kB, also after 14 lost tries.
- In the running app: online, offline, with a lost answer, when editing an old workout, and on two phones side by side (logging together, merging after a time offline, discarding, finishing).
- Related web, server and native tests pass. Two test helpers changed: a phone that was meant to be offline now is, and a sample workout no longer holds a superset of one. Their checks are unchanged.

**To try it:** start a workout, group two exercises, tick a set, remove one from its menu and press Undo. Remove it again and finish.

## Risks

- After a save without an answer the phone reads the server once before it sends again. Finishing can then wait for a read and a save, up to 10 seconds each, instead of one.
- Every message at the bottom of the app now stays at least a second after a press ends.
- Undo after you have added the same exercise again keeps the sets of both, but can drop the old row's note.
- Adds one nullable database column (migration 0076, tested up and down).
- **Installed apps that are not yet updated** sync exactly as before, including the old fault.
- **Still open, as before this change:** two ways in which finishing on one phone can drop sets from another. If a phone never got any answer during a workout and another device logged into it, finishing on the first phone drops the other device's sets. And if a phone logged sets offline while the other one finished the workout, those sets are cleared when it reconnects. One change that follows this one closes both (D17 in the review's change list); best merged right after it.
- As before: one phone can show a needless "Both devices changed" question when a discard has not got through yet and the next workout is started. Nothing is lost.
- As before this change: signing out before a pending save has gone through clears the workout from the phone without a warning. #693 changes that.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the shared fixes for lost answers, finishing and reopening reach the native app with its next build. Its own Undo still puts the whole list back; that gap is recorded in `mobile/PARITY.md`.

Platforms: both (removing with Undo: web, mobile gap recorded in mobile/PARITY.md)

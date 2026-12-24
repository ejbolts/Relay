**Merge #688 first.** This branch contains its commits and builds on its notes of saves that got no answer. Planned as [A19 in the review's change list](https://github.com/ejbolts/Relay/blob/d7e70dd448ce1d4d4dc4232ad9818d54e6bab5f6/docs/reviews/2026-12-24-app-review/CHANGES.md#a19-signing-out-never-drops-a-workout-without-a-word).

## What changed and why

On a weak connection a save can reach the server while its answer is lost. If you then pressed Undo, the phone took its workout for saved, and signing out removed the only right version without a word.

- **Relay now asks first**, with the question it already had, and keeps the workout for your next sign-in. A comment still waiting to be sent counts too. With everything sent, it asks nothing, as before.
- **Deleting an account removes everything Relay stored for it in the browser**, including waiting comments, body check-ins, reactions and finished workouts, also when another account has signed in on the phone since. Whatever another account left on the phone stays.
- **Two open tabs:** when a session ended, the second tab could throw the live workout away. It now always finds whose workout it is and keeps it.
- **A false message is gone:** signing out sometimes ended with "You were signed out. Your workout is saved."

## Before and after

Signing out after a removal was undone while its answer was lost:

| Before: signed out at once, the workout is gone | After: Relay asks |
| --- | --- |
| <img width="250" alt="Before: the sign-in screen, without a question" src="https://raw.githubusercontent.com/ejbolts/Relay/4c830da55495be1852f0044a842a38df7fccf080/app-review-2026-12-24/sign-out/sign-out-lost-answer-before-390x844.jpg"> | <img width="250" alt="After: Sign out? Changes not yet saved to Relay stay on this device" src="https://raw.githubusercontent.com/ejbolts/Relay/4c830da55495be1852f0044a842a38df7fccf080/app-review-2026-12-24/sign-out/sign-out-lost-answer-after-390x844.jpg"> |

| 360 x 780 | 440 x 956 | Dark |
| --- | --- | --- |
| <img width="250" alt="The question at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/4c830da55495be1852f0044a842a38df7fccf080/app-review-2026-12-24/sign-out/sign-out-lost-answer-after-360x780.jpg"> | <img width="250" alt="The question at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/4c830da55495be1852f0044a842a38df7fccf080/app-review-2026-12-24/sign-out/sign-out-lost-answer-after-440x956.jpg"> | <img width="250" alt="The question in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/4c830da55495be1852f0044a842a38df7fccf080/app-review-2026-12-24/sign-out/sign-out-lost-answer-after-dark-390x844.jpg"> |

## How it was checked

- An independent reviewer tried to lose training with it. With one tab, 1,500 random runs of the real sync lost nothing without a word, except for one known case (see Risks).
- The reviewer found two faults, both fixed and tested. Deleting account A could clear work of account B, if B signed in at that moment. And two tabs whose session ended together lost the workout in 5 of 10 tries (3 of 10 before this change); with the fix 12 of 12 were kept.
- A second review found that check-ins of a deleted account stayed on the phone when somebody else had signed in before. The same was true for reactions and finished workouts. All three are cleared now, with tests that failed before; other accounts' waiting work stays.
- The steps that lost B's workout were repeated in the running app after the fix: B's finished workout and comment stay, and nothing of A is left.
- 350 related web tests, 117 native tests, typecheck, lint and build.

**To try it:** in the browser's tools, block the answer to `/api/active-workout`, remove an exercise with ticked sets and press Undo. Then Settings > Account & privacy > Sign out. Sign out, sign in again: the exercise is there.

## Risks

- Relay may ask once more than needed after a failed save, until it has read the server's copy again.
- If the server handles a save only after you have signed out and everything looked sent, the question can still be missing. With two tabs open, a read by the other tab can hide it too.
- If the answer to "Delete account" itself is lost, what was stored for that account stays on the phone.
- As before, a different account signing in on the same phone discards a live workout.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app has no such gap, since it asks whenever a workout is on the phone. It could also mention waiting check-ins, reactions and comments, and clear what is left after an account is deleted.

Platforms: web (difference recorded in mobile/PARITY.md)

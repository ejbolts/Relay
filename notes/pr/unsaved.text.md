## What changed and why

Leaving the split editor threw away every change without a word, whichever way you left. So did leaving an exercise's note or the workout's name. In Profile sharing, a new choice looked saved while it still waited for its button. Planned as A9 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

- **Leaving any of these now asks "Discard changes?"**, but only when there is something to lose. "Keep editing" returns to it as it was. "Cancel" in the note and the name still closes at once.
- **Profile sharing says what still applies**, in a line above the button: "Not changed yet. Your profile is still public." Leaving the page returns to the saved choice.
- **If a sharing save fails**, Relay reads the choices again before it says who can see your profile, because the change may have been stored although the answer never arrived.

The question is the one past workouts already had, now shared by them all.

## Before and after

Changing a split and pressing Back:

A new choice in Profile sharing, not confirmed yet:

## Pictures

10 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/unsaved`, which shows them with this text.

## How it was checked

- Every way out was tried on the old and the new build at three phone sizes, and on the new build in dark, at a desktop size and with an account full of long names.
- An independent reviewer found that a sharing save whose answer was lost could say "still private" about a public profile. That is fixed: the answer was cut off after the server had stored the change, in both directions, and the page then showed what the server held.
- The reviewer then checked the fixes again, including a save and a read that both fail, and recommends merging.
- 196 related web tests, the native app's typecheck and its 99 related tests, types, lint and build pass. Ticking and adding a set took as long as before.

**To try it:** open Edit split, add a set and press Back. Choose Keep editing and the set is still there. Press Back again and choose Discard, and the split is as it was.

## Risks

- A question that appears when nothing changed would be a nuisance, so the editor compares what would be saved with what was there.
- A workout that was waiting to start asks first if the split has changes.
- Not covered: reloading or closing the app, being signed out from another device, and tapping a phone notification still lose unsaved changes.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the app's split editor, exercise note, workout name and Profile sharing need a check for the same loss. After a save whose answer is lost, the app also still shows the earlier sharing choice. Both are recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

## What changed and why

Leaving the split editor threw away every change without a word, whichever way you left. So did leaving an exercise's note or the workout's name. In Profile sharing, a new choice looked saved while it still waited for its button. Planned as [A9 in the review's change list](https://github.com/ejbolts/Relay/blob/4c2182e4f5fcf0eab44b71a473d1567cc61514d9/docs/reviews/2026-12-24-app-review/CHANGES.md#a9-unsaved-changes-are-never-dropped-without-a-word).

- **Leaving any of these now asks "Discard changes?"**, but only when there is something to lose. "Keep editing" returns to it as it was. "Cancel" in the note and the name still closes at once.
- **Profile sharing says what still applies**, in a line above the button: "Not changed yet. Your profile is still public." Leaving the page returns to the saved choice.
- **A split that is still being saved is kept too.** A workout that was waiting to start used to open over the editor. If the save then failed, the new name, days and start date were gone. Now that workout opens once the split is saved, and if the save fails the editor stays as it was.
- **Your own tap still opens its screen at once.** If the split's save fails after that, a message says "Your split wasn't saved." Its **Edit split** button opens the editor again as you typed it. The message stays until you answer it, also while you look at another app. If the connection broke before an answer came, it says "may not have been saved".
- **With large text, a message's buttons go below it.** At 200 % this message could not be read at all.
- **If a sharing save fails**, Relay reads the choices again before it says who can see your profile, because the change may have been stored although the answer never arrived.

The question is the one past workouts already had, now shared by them all.

## Before and after

Changing a split and pressing Back:

| Before: Home opens, the changes are gone | After: Relay asks |
| --- | --- |
| <img width="250" alt="Before: Home, without a question" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/split-leave-with-changes-before-390x844.jpg"> | <img width="250" alt="After: Discard changes? Your changes to this split will be lost" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/split-leave-with-changes-after-390x844.jpg"> |

| 360 x 780 | 440 x 956 | Dark |
| --- | --- | --- |
| <img width="250" alt="The question at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/split-leave-with-changes-after-360x780.jpg"> | <img width="250" alt="The question at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/split-leave-with-changes-after-440x956.jpg"> | <img width="250" alt="The question in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/split-leave-with-changes-after-dark-390x844.jpg"> |

A new choice in Profile sharing, not confirmed yet:

| Before | After |
| --- | --- |
| <img width="250" alt="Before: Private looks chosen" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/settings-sharing-choice-waits-before-390x844.jpg"> | <img width="250" alt="After: Not changed yet. Your profile is still public" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/settings-sharing-choice-waits-after-390x844.jpg"> |

| 360 x 780 | 440 x 956 | An exercise's note |
| --- | --- | --- |
| <img width="250" alt="Profile sharing at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/settings-sharing-choice-waits-after-360x780.jpg"> | <img width="250" alt="Profile sharing at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/settings-sharing-choice-waits-after-440x956.jpg"> | <img width="250" alt="The question when leaving a changed exercise note" src="https://raw.githubusercontent.com/ejbolts/Relay/ba7e6bbbb40f70b0a7b5e3bce6be31a20af61bcc/app-review-2026-12-24/unsaved/logger-exercise-note-back-after-390x844.jpg"> |

## How it was checked

- Every way out was tried on the old and the new build at three phone sizes, and on the new build in dark, at a desktop size and with an account full of long names.
- An independent reviewer found that a sharing save whose answer was lost could say "still private" about a public profile. That is fixed: the answer was cut off after the server had stored the change, in both directions, and the page then showed what the server held.
- The reviewer then checked the fixes again, including a save and a read that both fail, and recommends merging.
- **A fourth review round** found the loss while a split is being saved. It was repeated in the running app before and after the fix, with a save that fails and one that works.
- The same start also closed an earlier workout you were correcting without a word. It now asks when there are changes, waits while they are being saved, and lets you finish a name or note you are typing.
- Fifteen new tests cover both. Eight of the first twelve fail without the fix; the other four guard what already worked. The last three are for the message staying. In the running app the tap on another screen was sent by a script, because the editor covers the whole page.
- **An independent recheck** went through refused, offline and lost saves, Back and Forward, a running workout and signing out. It found that the message left after 7 seconds and took the split with it, and that it was unreadable at 200 % text. Both are fixed: measured from 320 to 440 px at 100, 150, 175 and 200 % text.
- 196 related web tests, the native app's typecheck and its 99 related tests, types, lint and build pass. Ticking and adding a set took as long as before.

**To try it:** open Edit split, add a set and press Back. Choose Keep editing and the set is still there. Press Back again and choose Discard, and the split is as it was.

## Risks

- A question that appears when nothing changed would be a nuisance, so the editor compares what would be saved with what was there.
- A workout that was waiting to start asks first if the split has changes. While the split is being saved it waits as long as the save does. If you tap another screen meanwhile, you stay there and the workout does not start.
- Closing the message about a split that wasn't saved gives up what you typed. Until then no What's new or guide opens on its own.
- If a new split was stored but the answer got lost, saving it again makes a second copy. The editor could already do that before.
- Not covered: reloading or closing the app, being signed out from another device, and tapping a phone notification still lose unsaved changes.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the app's split editor, exercise note, workout name and Profile sharing need a check for the same loss. After a save whose answer is lost, the app also still shows the earlier sharing choice. Both are recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

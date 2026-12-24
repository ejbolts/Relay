Can be merged on its own, in any order. Planned as [A4 in the review's change list](https://github.com/ejbolts/Relay/blob/019aef1e922c4e0cc6573ba4a4369ef5b79457ac/docs/reviews/2026-12-24-app-review/CHANGES.md#a4-back-closes-the-open-menu-first).

## What changed and why

With a menu open in a workout, the phone's Back put the whole workout away instead of closing the menu. Escape did the same from three menus.

Back and Escape now close the newest open menu first and return the focus to its button. With nothing open they work as before. A tap outside now also closes the exercise menu.

Menus register themselves while they are open, next to the popups the app already handled (`overlayBack.ts`). A menu inside a popup closes before the popup; one under a popup waits.

## Before and after

| Before: Back at about 4 seconds puts the whole workout away | After: Back at about 5 seconds closes the exercise menu, at 9 seconds the set type menu, and at 10 seconds, with nothing open, the workout |
| --- | --- |
| ![Before: Back with a menu open leaves the workout](https://raw.githubusercontent.com/ejbolts/Relay/4e43d582cbcc5ab9e04239e06f9f9274af683b57/app-review-2026-12-24/back-menus/workout-menus-back-before-360x780.gif) | ![After: Back closes one menu at a time](https://raw.githubusercontent.com/ejbolts/Relay/4e43d582cbcc5ab9e04239e06f9f9274af683b57/app-review-2026-12-24/back-menus/workout-menus-back-after-360x780.gif) |

After one press of Back, at three sizes. The workout stays where it was:

| The menu is open | 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- | --- |
| <img width="250" alt="The exercise menu open" src="https://raw.githubusercontent.com/ejbolts/Relay/4e43d582cbcc5ab9e04239e06f9f9274af683b57/app-review-2026-12-24/back-menus/workout-exercise-menu-open-390x844.jpg"> | <img width="250" alt="The workout after Back at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/4e43d582cbcc5ab9e04239e06f9f9274af683b57/app-review-2026-12-24/back-menus/workout-exercise-menu-back-after-360x780.jpg"> | <img width="250" alt="The workout after Back at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/4e43d582cbcc5ab9e04239e06f9f9274af683b57/app-review-2026-12-24/back-menus/workout-exercise-menu-back-after-390x844.jpg"> | <img width="250" alt="The workout after Back at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/4e43d582cbcc5ab9e04239e06f9f9274af683b57/app-review-2026-12-24/back-menus/workout-exercise-menu-back-after-440x956.jpg"> |

## How it was checked

- All 16 menus close with Back and with Escape in the running app.
- Also two menus at once, a popup over a menu, two quick presses, Back swipes made with simulated touches, and Chromium's own swipe-to-go-back (three of three: the first closes the menu, the second leaves).
- An independent review in two rounds found three faults, all fixed: a Back that did nothing after a drag near the side of the screen, one used up by details hidden under the workout's header, and the browser's own swipe leaving the screen as well. Each has a test that fails without its fix.
- 288 related tests, build, lint and types pass. Ticking and adding a set take as long as before.

**To try it:** start a workout, open an exercise's menu and press Back. The menu closes and the workout stays. Press Back again and the workout is put away.

## Risks

- Back swipes were tried in a desktop browser with simulated fingers, never on a real phone. Please try one on an Android phone and an iPhone.
- If a drag near the side of the screen closes a menu and Back is pressed within a second, that Back only counts as closing the menu.
- "Add note" in the workout menu opens the workout details, so leaving from there takes one more Back.
- A menu opened as the very first thing after launch: Back still closes the app. That is planned as a change of its own.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app's sheets already close on Back, so nothing changes there.

Platforms: web

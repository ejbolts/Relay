**Merge #685, #695, #701 and #726 first** (#726 needs #679, #698, #699 and #717; #699 contains #680). This branch contains their commits, because they change the same menus. No server change and no migration. Planned as [A14 in the review's change list](https://github.com/ejbolts/Relay/blob/7b6b614e301fbc2939b5164fc62e9af11e0c9c1e/docs/reviews/2026-12-24-app-review/CHANGES.md#a14-menus-that-look-like-one-app).

## What changed and why

The menu of an exercise, of the workout and of a check-in on Body had three different corners, text sizes and spacings. They now share one look, from one small stylesheet.

- **Same items, same names, same order.**
- **Every item is at least 44 px high.** Set types were 40, a friend's menu 36, and Body's Delete and Cancel 36.
- **What removes something is red, with a line above it.** Remove exercise has the same bin as Discard workout.
- **Six more menus take the same look:** split editor, set type, exercise page, Add, Export and a friend's profile. They were already close to it. Start keeps its three round buttons.
- **A menu opened low on the screen scrolls into view.** Before, only 3 of the exercise menu's 8 items showed there until you scrolled by hand.
- **A double tap removes nothing.** The menu slides up under the finger, so a second tap where the button was could land on Remove exercise. For one second it is ignored there. Taps elsewhere, keys and screen readers are not affected.
- **Room for the iPhone's home bar** below a menu opened at the foot of the screen.
- **Motion:** a menu fades in and moves 4 px out of its button in 0.14 s, to show where it came from. With reduced motion it appears at once.

I compared two looks: the workout menu's (raised, no lines) and a plain card with a line between all items. The plain card sinks into the page in the dark theme, and its lines run together with the set rows behind it.

## Before and after

| | Before | After |
| --- | --- | --- |
| Exercise menu, 390 x 844 | <img width="250" alt="Before: a white card with lines and small text" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-before-390x844.jpg"> | <img width="250" alt="After: the shared look" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-after-390x844.jpg"> |
| Workout menu | <img width="250" alt="Before: the look the others now share" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/workout-menu-before-390x844.jpg"> | <img width="250" alt="After: almost unchanged" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/workout-menu-after-390x844.jpg"> |
| Body menu | <img width="250" alt="Before: a third style" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/body-menu-before-390x844.jpg"> | <img width="250" alt="After: the shared look" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/body-menu-after-390x844.jpg"> |
| Dark theme | <img width="250" alt="Before: lines and small text in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-dark-before-390x844.jpg"> | <img width="250" alt="After: the shared look in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-dark-after-390x844.jpg"> |
| 360 x 780 | <img width="250" alt="Before: at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-before-360x780.jpg"> | <img width="250" alt="After: at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-after-360x780.jpg"> |
| 440 x 956 | <img width="250" alt="Before: at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-before-440x956.jpg"> | <img width="250" alt="After: at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-after-440x956.jpg"> |
| Opened low on the screen | <img width="250" alt="Before: most items are below the screen" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-low-before-390x844.jpg"> | <img width="250" alt="After: all items show, above the rest timer" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/exercise-menu-low-after-390x844.jpg"> |
| A friend's menu (its place comes from #701) | <img width="250" alt="Before: it runs off the screen" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/friend-menu-before-360x780.jpg"> | <img width="250" alt="After: inside the screen, in the shared look" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/friend-menu-after-360x780.jpg"> |

The two looks side by side: <img width="250" alt="Left: the chosen look. Right: a plain card with lines. Light above, dark below" src="https://raw.githubusercontent.com/ejbolts/Relay/b22b79c73d692a975ed6594d30e8406991c97d36/app-review-2026-12-24/menus/two-looks-compared.jpg">

## How it was checked

- **Every menu opened and measured** at 390 px in both themes, at 360, 440 and 1,440 px, and with long names (`sample-edge`): every item is at least 44 px high.
- **320 to 440 px in steps of 10:** no item breaks onto a second line or leaves its menu.
- **Text at 200 % on a 320 px phone:** long names wrap. This found a fault of mine, the Export menu running off the right edge. Fixed and measured again; the set type and check-in menus, which stuck out before as well, now stay inside too.
- **Opened low on the screen** at 360, 390 and 440 px, also with the rest timer running: every item can be reached. Once, Body's Delete step measured as partly under the tab bar. The measurement was taken before the menu had stopped moving; in all later ones it ends above the bar.
- **Double taps in the running app** on an exercise's ⋮ at the foot of the screen: 16 second taps within a second landed on a menu item, 15 of them on Remove exercise, with and without reduced motion. Nothing was removed. A tap after 1.3 seconds still works.
- **An independent reviewer** checked every menu again and found the double tap, a missing room for the home bar and a light background that differed slightly from the other cards. All three are fixed here.
- **Keyboard, Back, Escape and a tap outside** on seven menus: they close, and Escape and Back return the focus to the button, as before. The exercise menu's items now show the keyboard's focus ring, which was missing.
- **Tests:** 463 related tests in 20 files pass, with longer time limits. With the normal limits many time out on this busy machine, the same way with and without this change. Types, lint and formatting are clean. New tests check that every menu uses the shared look, that items are 44 px, and that no menu's own stylesheet sets its look again.
- Merges without a conflict with each open pull request and nine branches to come, tried one at a time.

**To try it:** start a workout, open an exercise's ⋮ and then the workout's ···. Open the ⋮ of the last exercise with its name low on the screen. On Body, open a check-in's ⋮ and tap Delete.

## Risks

- Looks, the scroll when a menu opens low, and the one second in which a second tap on the same spot is ignored. What the menu items do has not changed.
- The page keeps room for the tab bar when it scrolls to something. `feature/finishing-touches` adds the same line, so the two merge cleanly.
- With text at 200 % on a 320 px phone the workout menu shows about two items at a time and scrolls, as before.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ nothing to do. The app opens the phone's own action sheet, as noted in `mobile/PARITY.md`.

Platforms: web (difference recorded in mobile/PARITY.md)

**Merge #681 and #692 first.** This branch contains their commits. No server change and no migration. Planned as [D11 in the review's change list](https://github.com/ejbolts/Relay/blob/6f628ca8470ac8a6bca52db15ba8acce4dbc277c/docs/reviews/2026-12-24-app-review/CHANGES.md#d11-finishing-touches).

## What changed and why

Small things that looked unfinished, one line each.

- **Large text in popups:** titles no longer run under the close or Save button, and button labels wrap instead of being cut off. At normal text size nothing moves.
- **Cardio metrics:** the popup is readable in the light theme.
- **Opened workouts:** the nearly black line between exercises is gone; the light one stays.
- **Notifications:** the date has its own line, without the dot in front of it.
- **App guide:** it named a tab called Find, which doesn't exist. It says Friends now.
- **Profile name:** Settings, its search and the people search use this one name.
- **New badge or border:** a short message confirms "Pin badge" and "Wear border".
- **Keyboard:** the control in focus no longer hides under the tab bar. After a popup opened from an exercise's menu, focus returns to that menu.

Left out, because other pull requests cover them: "Display name" on the sign-up screen (#677) and focus after removing an exercise (#688).

## Before and after

| Large text (200%), before | After |
| --- | --- |
| <img width="250" alt="Before at 320 pixels: the title runs under the close button and Save measurements is cut off" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/popup-measurements-before-text200-320x844.jpg"> | <img width="250" alt="After: the title and the button label are whole" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/popup-measurements-after-text200-320x844.jpg"> |
| <img width="250" alt="Before at 360 pixels: Edit split runs under Save" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/popup-edit-split-before-text200-360x780.jpg"> | <img width="250" alt="After: Edit split stands beside Save" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/popup-edit-split-after-text200-360x780.jpg"> |

| Cardio metrics, light theme, before | After |
| --- | --- |
| <img width="250" alt="Before: black fields and pale labels" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/cardio-metrics-dialog-before-390x844.jpg"> | <img width="250" alt="After: light fields and readable labels" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/cardio-metrics-dialog-after-390x844.jpg"> |

| Opened workout, before | After |
| --- | --- |
| <img width="250" alt="Before: a nearly black line under each exercise" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/training-opened-workout-before-390x844.jpg"> | <img width="250" alt="After: one light line between exercises" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/training-opened-workout-after-390x844.jpg"> |

| Notifications, before | After |
| --- | --- |
| <img width="250" alt="Before: the date line starts with a dot" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/home-notifications-before-390x844.jpg"> | <img width="250" alt="After: the date on its own line" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/home-notifications-after-390x844.jpg"> |

| App guide, before | After |
| --- | --- |
| <img width="250" alt="Before: Use Find to search for people" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/guide-social-before-390x844.jpg"> | <img width="250" alt="After: Open Friends to search for people" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/guide-social-after-390x844.jpg"> |

| Profile name, before | After |
| --- | --- |
| <img width="250" alt="Before: the field is called Name" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/settings-profile-name-before-390x844.jpg"> | <img width="250" alt="After: the field is called Profile name" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/settings-profile-name-after-390x844.jpg"> |

| After Pin badge, before | After |
| --- | --- |
| <img width="250" alt="Before: the popup closes and nothing says the badge is pinned" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/unlock-pinned-before-390x844.jpg"> | <img width="250" alt="After: the message Badge pinned to your profile" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/unlock-pinned-after-390x844.jpg"> |

| Keyboard focus on Home, before | After |
| --- | --- |
| <img width="250" alt="Before: the control in focus is under the tab bar" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/home-keyboard-focus-before-390x844.jpg"> | <img width="250" alt="After: the same control stands above the tab bar" src="https://raw.githubusercontent.com/ejbolts/Relay/4dc34d49b4c2bbbf111cb61b66efe2255f21a24b/app-review-2026-12-24/finishing-touches/home-keyboard-focus-after-390x844.jpg"> |

## How it was checked

- **Popups with large text:** eight popups measured by script at 320, 360 and 390 px with 200% text. On 320 px the title ran under a button in all of them before; now in none, and no button label is cut off.
- **Popups at normal text size:** the same eight have the same measurements as before at 390 px.
- **Keyboard:** 45 presses of Tab on each screen. The tab bar covered 7 controls on Home, 4 on Social and 4 on Body before; now none. After Swap, Group as superset, Reorder and note, focus was lost before; now it is on the menu again.
- **Light and dark:** every item at 390 px; Notifications also at 360, 440 and 1440 px.
- **An independent review** found one fault: opened comments on Social came to rest too high above the tab bar. That is fixed, and the title of Training blocks keeps its words whole in large text. Focusing a search field makes no screen jump, also in a window as low as with a keyboard open.
- **Tests:** the related web tests, typecheck, lint and build. New tests cover the focus after a menu's popup and the message after pinning. The phone app's typecheck and its 52 related tests pass.
- Five tests that wait one second for the emoji picker fail on this busy machine. With a longer wait all 66 tests in those files pass.

**To try it:** set the browser's text size to 200%, then open Edit split and Body > Log measurements on a phone.

## Risks

- **Focus and scrolling:** the browser now scrolls a control above the tab bar whenever it takes focus. That affects every screen with the tab bar.
- **Long words:** at 200% text on the narrowest phones a word like "measurements" breaks in the middle. Before, it was cut off.
- **Notifications:** where the name and the date used to share a line, a row is one line taller.
- With 200% text the page numbers in Notifications still need a sideways scroll, as before.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the app's editor says Name, its sign-up Display name and its people search Account name. "Profile name" could be used there too. The app guide's sentence and the name in the settings search are shared, so the app gets those two. The difference is recorded in `mobile/PARITY.md`.

Platforms: web; the app guide and the settings search also change in the app (gap recorded in mobile/PARITY.md)


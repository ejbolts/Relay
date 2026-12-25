**Merge #685, #702 and #735 first** (#735 needs #713 and what comes before it). This branch contains their commits, so until then their changes show up here too. Planned as [A5 in the review's change list](https://github.com/ejbolts/Relay/blob/49d1c0dc9dd47ad23fa60a64006631e4517642a2/docs/reviews/2026-12-24-app-review/CHANGES.md#a5-back-goes-one-place-back).

## What changed and why

Back often went somewhere else than where you came from.

| Back from | Before | Now |
| --- | --- | --- |
| Training, Social or Body | the app closes | Home, then the app closes |
| an exercise in the list | your sessions | the list |
| a settings page | Home | Settings |
| a popup you opened on Home | the app closes | the popup closes |
| Home, after putting a workout away | the workout opens again | the app closes |
| Edit Home with a change | the app closes, the change is lost | "Discard changes?" |

- **The arrow at the top** does the same. An exercise opened in a workout goes back to the workout, not to the list.
- **Settings pages carry their own name,** such as "Appearance". Every page used to say "All settings".
- **A reload keeps your place** on an exercise or a settings page.
- **Tabs are not replayed:** after Training, Social, Body, one Back goes Home.
- **The browser's own Back button** can close a menu or a question and then go on. Before, a second press after closing something left the app, and typed text was lost.
- **A friend's or Train together link** opened while Home's notifications are showing is no longer lost.
- **Large text:** a page's title takes two lines instead of being cut off.

The order is kept in one new file, `appHistory.ts`: Home at the bottom, a tab above it, then what you opened from there.

Pull request #735 steps back by itself when a Train together link is opened over an unfinished edit. If the save finishes in that same moment, the editor now still closes.

**Please merge this in the same release as the other pull requests.** With all of them together, Save in the split editor often ended on "Your splits", without a tab bar, instead of Home: the app took its own step back for yours. With this change that cannot happen, because only a Back you make yourself closes something.

## Pictures

One press of Back, from the settings page Appearance and from an exercise:

| Before | After | Before | After |
| --- | --- | --- | --- |
| <img width="250" alt="Before: Back from Appearance shows Home" src="https://raw.githubusercontent.com/ejbolts/Relay/f6f375271186ab343fe0fce8113cb131dfbc9633/app-review-2026-12-24/back-one-place/settings-appearance-back-before-390x844.jpg"> | <img width="250" alt="After: Back from Appearance shows Settings" src="https://raw.githubusercontent.com/ejbolts/Relay/f6f375271186ab343fe0fce8113cb131dfbc9633/app-review-2026-12-24/back-one-place/settings-appearance-back-after-390x844.jpg"> | <img width="250" alt="Before: Back from an exercise shows the sessions" src="https://raw.githubusercontent.com/ejbolts/Relay/f6f375271186ab343fe0fce8113cb131dfbc9633/app-review-2026-12-24/back-one-place/training-exercise-back-before-390x844.jpg"> | <img width="250" alt="After: Back from an exercise shows the list of exercises" src="https://raw.githubusercontent.com/ejbolts/Relay/f6f375271186ab343fe0fce8113cb131dfbc9633/app-review-2026-12-24/back-one-place/training-exercise-back-after-390x844.jpg"> |

New, at three sizes: Back while Home is being edited.

| 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- |
| <img width="250" alt="The question at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/f6f375271186ab343fe0fce8113cb131dfbc9633/app-review-2026-12-24/back-one-place/home-edit-back-after-360x780.jpg"> | <img width="250" alt="The question at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/f6f375271186ab343fe0fce8113cb131dfbc9633/app-review-2026-12-24/back-one-place/home-edit-back-after-390x844.jpg"> | <img width="250" alt="The question at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/f6f375271186ab343fe0fce8113cb131dfbc9633/app-review-2026-12-24/back-one-place/home-edit-back-after-440x956.jpg"> |

## How it was checked

- 60 ways in and out are scripted, and the main ones were compared with the old build: Back, the arrow, the tab bar, browser Forward, a reload, taps 0 to 90 ms apart, starting, finishing and discarding a workout. All 60 end in the right place at 390x844. The main ones were repeated at 360x780, 440x956 and 1440x900, in dark, and with two other sample accounts.
- Also while something is being saved, with a question open over a popup, after opening from a notification, a friend's link or a Train together link, with simulated edge swipes, and with the browser's own Back button (14 ways, and 8 with quick presses) and Alt+Left.
- That found faults of the first version, all fixed: Back from an unchanged split editor left the app, a tap on Home did so after the open address was opened again, Back closed the app during the app guide, and the arrow reopened a settings page. Each has a test that fails without its fix. So has the Save in the split editor.
- With a split whose save fails after you went to another screen (#702): "Edit split" in the message opens it as you typed it, one Back asks, and Discard ends where you were.
- An independent review found two more, fixed with tests as well: after a reload with a popup open the app missed its own first step back, so a later tap on Home could leave the app, and the Back button left the app right after it had closed something.
- **A last independent check** of the finished branch recommends merging. After 34 finished workouts with answers 1, 3 and 6 seconds late, Back never lost the summary and no workout was lost or saved twice. Opening the summary takes as long as before, about 6 seconds with answers 3 seconds late. It found the lost link above, which is fixed with a test.
- Tried together with the open pull requests that touch the same screens (#734, #736 to #742): types and tests pass. With all of them together and the browser slowed four times, Save in the split editor went Home 0 of 10 times without this change and 10 of 10 with it.
- Texts and layout of the changed screens: nothing new wraps or overlaps from 320 to 440 pixels.
- Related web and mobile tests, types, lint and build pass.

**To try it:** open Training, Exercises, then any exercise. Press Back three times: the list, Home, and the app closes. Then open Edit Home, hide a card and press Back.

## Risks

- Every screen uses this. If a step in the browser's history goes missing, Back could need a second press.
- A popup that opens by itself on Home, such as the weekly review, and that you have not touched: the browser's Back button still leaves the app. Browsers ignore what a page adds to the history without a tap.
- Two very quick presses of the Back button on a screen directly above Home can still leave the app, unsaved text included: the app needs a moment to come back to its place. Before, any second press did.
- Phones were only imitated in a desktop browser. Please try Back on an Android phone and the edge swipe on an iPhone.
- Cardio's own pages are not covered: Back still leaves Training there.
- If a link opens the app straight on a screen, Back leaves the app, as before.
- It adds 2.5 KB (compressed) to what loads before Home.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ by its source the native app already goes from a tab to Home and asks before leaving Edit Home. Try the phone's Back from an exercise opened in a workout, and from a settings page.

Platforms: web

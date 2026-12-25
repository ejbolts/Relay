**Merge #681, #686, #699 and #732 first** (#686 needs #682, #699 needs #680, #732 needs #692). This branch contains their commits, so until then their changes show up here too. Planned as [A11 in the review's change list](https://github.com/ejbolts/Relay/blob/3e1553a64b7b7942dd533335a525a4d808a61d1b/docs/reviews/2026-12-24-app-review/CHANGES.md#a11-popups-wait-their-turn).

## What changed and why

The weekly review, What's new and new rewards opened wherever you were: over Training, over Social, under your finger, during a workout. They then counted as seen.

Now they wait their turn.

- **Only on Home**, once the screen has been left alone for 0.6 seconds.
- **One per visit.** Coming back on another day is a new visit.
- **Never once you have started tapping**, and never during a workout.
- **A tap meant for the screen below does nothing** in the first 0.4 seconds after a popup appears.
- **What you open yourself always opens:** the version badge, the bell, Settings.

Nothing is lost by waiting. The bell lists What's new and the review, the Collection has the rewards.

**A fault fixed:** a review you had already seen on another device could open again. When the server was slow or away, the phone took its own older copy for the answer.

## Before and after

**Tapping Training while the app is still loading**

| Before | After |
| --- | --- |
| ![Before: Training is tapped and the weekly review opens over it](https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-training-before.gif) | ![After: Training is tapped and simply opens](https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-training-after.gif) |
| <img width="250" alt="Before at 360 pixels: the review covers Training" src="https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-training-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: Training" src="https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-training-after-360x780.jpg"> |
| <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-training-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-training-after-440x956.jpg"> |

**Opening the app during a workout**

| Before | After |
| --- | --- |
| <img width="250" alt="Before: the review covers Resume" src="https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-workout-before-390x844.jpg"> | <img width="250" alt="After: Home with Resume in reach" src="https://raw.githubusercontent.com/ejbolts/Relay/f7ac68c4b491c9600718257c42eec730fbb92f5e/app-review-2026-12-24/popups-wait/popups-workout-after-390x844.jpg"> |

## Each popup

| Popup | Before | Now |
| --- | --- | --- |
| Weekly review | On any screen, also during a workout | Home, one per visit |
| What's new | Again after a slow answer, though already seen | Home, one per visit, not again |
| Rewards that were waiting | On Training too, and 5 seconds after another popup | Home, one per visit |
| A reward you just earned | After Done, or where you saved a weigh-in or cardio | After Done just as fast; otherwise when you next open Home |
| Tour for a new account | Tour, then the import step | The same |
| Home Screen guide | One per visit | The same, and not once you have tapped |
| Turn on rest alerts? | Over the workout just started | The same, but not once you have tapped in it |
| Tips | After 1.5 quiet seconds | Also not under a finger or while scrolling |

Not changed: the finish popup, "Still working out?" and sync conflicts. They answer something that is already happening.

## How it was checked

- In the running app, old and new: slow answers, changing tabs while it loads, a finger held down, scrolling, a tap at the moment a popup opens, reward and review together, offline, reduced motion, a running workout, a second device, the next day, a new account.
- Done to the reward: 0.51 to 0.57 seconds with #681 alone, 0.52 to 0.53 now (six runs each, taking turns).
- **An independent review** tried to break it and recommends merging. It found one fault, now fixed with a test: somebody who scrolled at the very moment Home replaced its loading outline got no popup or tip until the next touch.
- Startup grows by 2.8 KB (compressed), just under 1 %.
- More than 300 related web tests and 65 mobile tests, typecheck, lint and build. The tips and the rest alerts "not once you have tapped" are covered by tests only.

**To try it:** open Relay and tap Training at once. Nothing opens over it. Close it, open it again and leave it alone: the review opens on Home. This needs a week with training that you have not reviewed yet.

## Risks

- Somebody who always taps at once sees the review and What's new only in the bell. That is the plan's choice.
- On a very slow connection the review waits for the next visit, because Relay cannot know yet whether you have seen it.
- "Seen" is still sent once. If that fails, another device can show the review again, as today.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rule is a shared file without browser code, `launchPrompts.ts`. The native app already opens What's new and the review on Home only. It can use the same rule for fingers, workouts and late answers.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

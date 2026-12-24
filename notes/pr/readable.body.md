Can be merged on its own, in any order. Planned as [A6 in the review's change list](https://github.com/ejbolts/Relay/blob/cb365c442da85a444591c3ecfe3ff76156f20de1/docs/reviews/2026-12-24-app-review/CHANGES.md#a6-errors-and-colours-you-can-read-in-both-themes).

## What changed and why

In light mode, error messages were red words in a nearly black box, and Retry was blue on black. Coming days in the calendar, the name of your current block and the line above a superset were hard to see. A photo that could not load was an empty grey box.

- **Errors** use the theme's own colours, say what happened in plain words, and have a whole Retry button that asks again. "Something went wrong on our side" is only for the server's own faults, with the code.
- **Retry where it was missing:** Cardio and Import history have one when loading fails. It keeps the keyboard focus if it fails again.
- **"Try again" only where it can help.** A request that is refused, not found or too large says so.
- **Easier to read** in light, dark, OLED and tinted, with all six accents: coming days, the block's name, count badges, the ringing bell, the superset line, hints in empty fields and small grey text.
- **Hints in empty fields**, such as last time's measurements, are in normal weight, so they do not look typed.
- **A workout photo that cannot load** keeps its size, says so, and tries again when tapped.

## Before and after

**An error, light mode (server switched off for the comments)**

| Before | After |
| --- | --- |
| <img width="250" alt="Before: comments that could not load, light mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-comments-error-light-before-360x780.jpg"> | <img width="250" alt="After: comments that could not load, light mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-comments-error-light-after-360x780.jpg"> |
| <img width="250" alt="Before: comments that could not load, light mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-comments-error-light-before-390x844.jpg"> | <img width="250" alt="After: comments that could not load, light mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-comments-error-light-after-390x844.jpg"> |
| <img width="250" alt="Before: comments that could not load, light mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-comments-error-light-before-440x956.jpg"> | <img width="250" alt="After: comments that could not load, light mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-comments-error-light-after-440x956.jpg"> |

**Coming days in the calendar, dark mode**

| Before | After |
| --- | --- |
| <img width="250" alt="Before: the training calendar with coming days, dark mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/training-sessions-coming-days-dark-before-360x780.jpg"> | <img width="250" alt="After: the training calendar with coming days, dark mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/training-sessions-coming-days-dark-after-360x780.jpg"> |
| <img width="250" alt="Before: the training calendar with coming days, dark mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/training-sessions-coming-days-dark-before-390x844.jpg"> | <img width="250" alt="After: the training calendar with coming days, dark mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/training-sessions-coming-days-dark-after-390x844.jpg"> |
| <img width="250" alt="Before: the training calendar with coming days, dark mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/training-sessions-coming-days-dark-before-440x956.jpg"> | <img width="250" alt="After: the training calendar with coming days, dark mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/training-sessions-coming-days-dark-after-440x956.jpg"> |

**A photo that cannot load**

| Before | After |
| --- | --- |
| <img width="250" alt="Before: a workout photo that cannot load, light mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-photo-missing-light-before-360x780.jpg"> | <img width="250" alt="After: a workout photo that cannot load, light mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-photo-missing-light-after-360x780.jpg"> |
| <img width="250" alt="Before: a workout photo that cannot load, light mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-photo-missing-light-before-390x844.jpg"> | <img width="250" alt="After: a workout photo that cannot load, light mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-photo-missing-light-after-390x844.jpg"> |
| <img width="250" alt="Before: a workout photo that cannot load, light mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-photo-missing-light-before-440x956.jpg"> | <img width="250" alt="After: a workout photo that cannot load, light mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/social-feed-photo-missing-light-after-440x956.jpg"> |

**The line above a superset**

| Before | After |
| --- | --- |
| <img width="250" alt="Before: the live workout with a superset, light mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/logger-live-superset-light-before-360x780.jpg"> | <img width="250" alt="After: the live workout with a superset, light mode, 360x780" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/logger-live-superset-light-after-360x780.jpg"> |
| <img width="250" alt="Before: the live workout with a superset, light mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/logger-live-superset-light-before-390x844.jpg"> | <img width="250" alt="After: the live workout with a superset, light mode, 390x844" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/logger-live-superset-light-after-390x844.jpg"> |
| <img width="250" alt="Before: the live workout with a superset, light mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/logger-live-superset-light-before-440x956.jpg"> | <img width="250" alt="After: the live workout with a superset, light mode, 440x956" src="https://raw.githubusercontent.com/ejbolts/Relay/79b18b2ab8fe25b2fa9eb0de9ffa76f42b79569c/app-review-2026-12-24/readable/logger-live-superset-light-after-440x956.jpg"> |

## How it was checked

- Contrast was measured on the rendered page in five looks with six accents. Every changed text colour is at least 4.5:1, except an option that is dimmed because it cannot be chosen.
- Twenty kinds of failure went through the old and the new code: the error's kind, status and what the app then does are equal. Only the words differ.
- An independent reviewer pressed every Retry in the running app and asked for eight corrections. All are made.
- 236 related tests, typecheck, lint and build.

**To try it:** open Social, stop the server, open a workout's comments, start the server again and press Retry. For the colours, open Training in dark mode and look at the days after today.

## Risks

- The light theme's grey and red are slightly darker everywhere.
- The sign-in screen's words for a server fault come from a shared rule, so the native app shows the new ones too.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app keeps the size of a photo that cannot load but says nothing. It could use `missingPhotoLabel` and its texts from `workoutPhotoRules.ts`, and `requestFailureText` for failed requests. Light red text could use `#b03030`, because `#c53b3b` misses 4.5:1 on tinted buttons.

Platforms: web (mobile gap recorded in mobile/PARITY.md); the sign-in words for a server fault change in both

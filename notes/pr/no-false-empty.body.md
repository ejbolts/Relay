**Merge #680 first:** this builds on it, and until then its changes show up here too. Best merged after #698, which makes the red error text readable in the light theme; the "after" pictures show both together. Planned as [B1 in the review's change list](https://github.com/ejbolts/Relay/blob/77a382f26fcdc238c42d5b9a4f5e463a1bef4c09/docs/reviews/2026-12-24-app-review/CHANGES.md#b1-the-app-never-says-you-are-empty-before-it-knows).

## What changed and why

When Relay opened on a slow or failing connection, it could tell somebody with years of training that they had none: "0 workouts logged", "Your log is empty", "Log your first session". On a slowed-down device, 4 of 18 ordinary openings showed such a text for a moment (now 0 of 18). When a request failed, it stayed.

- **A screen says "empty" only when the server has said so.** Until then each card says it is loading.
- **After 10 seconds** Home, Training, Exercises and Body say "Still loading…" with a "Try again" button. When something failed, they say what could not be loaded, also with "Try again".
- **A planned workout still waits for the right weights.** It opens only once the training it is planned from has arrived. An empty workout starts at once, as before.
- Training no longer jumps when its answers arrive (layout shift 0.144 before, 0 now).

## Before and after: the server cannot be reached

| | 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- | --- |
| Training, before | <img width="250" alt="Before at 360 pixels: Your log is empty" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-training-could-not-load-all-before-360x780.jpg"> | <img width="250" alt="Before at 390 pixels: 0 workouts logged, Your log is empty" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-training-could-not-load-all-before-390x844.jpg"> | <img width="250" alt="Before at 440 pixels: Your log is empty" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-training-could-not-load-all-before-440x956.jpg"> |
| Training, after | <img width="250" alt="After at 360 pixels: Could not load your training data, Try again" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-training-could-not-load-all-after-360x780.jpg"> | <img width="250" alt="After at 390 pixels: Could not load your training data, Try again" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-training-could-not-load-all-after-390x844.jpg"> | <img width="250" alt="After at 440 pixels: Could not load your training data, Try again" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-training-could-not-load-all-after-440x956.jpg"> |
| Home, before | <img width="250" alt="Before at 360 pixels: Log your first session" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-home-could-not-load-all-before-360x780.jpg"> | <img width="250" alt="Before at 390 pixels: Log your first session" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-home-could-not-load-all-before-390x844.jpg"> | <img width="250" alt="Before at 440 pixels: Log your first session" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-home-could-not-load-all-before-440x956.jpg"> |
| Home, after | <img width="250" alt="After at 360 pixels: each card says what could not be loaded" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-home-could-not-load-all-after-360x780.jpg"> | <img width="250" alt="After at 390 pixels: each card says what could not be loaded" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-home-could-not-load-all-after-390x844.jpg"> | <img width="250" alt="After at 440 pixels: each card says what could not be loaded" src="https://raw.githubusercontent.com/ejbolts/Relay/d92c2fd8de4597e834040211d583abc71c4139ec/app-review-2026-12-24/no-false-empty/loading-home-could-not-load-all-after-440x956.jpg"> |

## How it was checked

- An independent reviewer let each of the five requests fail and hang on its own, with all 18 Home cards switched on. The false texts they still found are fixed.
- They also found that starting a planned workout after 10 seconds used old weights. It now gives the same sets as today's version, however slow the answer.
- Offline with saved copies, switching between two accounts, 320 to 440 px, 200% text, dark mode, reduced motion.
- Opening Home is as fast as before. This is about honesty, not speed.

**To try it:** stop the server while the app is open in a private window, or block `/api/dashboard` in the browser's network tools, and reload.

## Risks

- A planned start waits as long as the dashboard and workouts take, as it does today. "Empty" is the way around it.
- If Relay is served without HTTPS (not the documented set-up) and requests hang without failing, "Try again" can stay stuck behind them. Over HTTPS it recovers.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app has its own loading states and is unchanged. When its screens are next touched, `homePendingReads.ts` in the shared code has the rule and the wording.

Platforms: web

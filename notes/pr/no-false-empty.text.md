**Merge #680 first:** this builds on it, and until then its changes show up here too. Best merged after #698, which makes the red error text readable in the light theme; the "after" pictures show both together. Planned as B1 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

When Relay opened on a slow or failing connection, it could tell somebody with years of training that they had none: "0 workouts logged", "Your log is empty", "Log your first session". On a slowed-down device, 4 of 18 ordinary openings showed such a text for a moment (now 0 of 18). When a request failed, it stayed.

- **A screen says "empty" only when the server has said so.** Until then each card says it is loading.
- **After 10 seconds** Home, Training, Exercises and Body say "Still loading…" with a "Try again" button. When something failed, they say what could not be loaded, also with "Try again".
- **A planned workout still waits for the right weights.** It opens only once the training it is planned from has arrived. An empty workout starts at once, as before.
- Training no longer jumps when its answers arrive (layout shift 0.144 before, 0 now).

## Before and after: the server cannot be reached

## Pictures

12 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/no-false-empty`, which shows them with this text.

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

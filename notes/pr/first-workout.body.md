**Merge #684 and #695 first.** This branch contains their commits. Planned as [C7 in the review's change list](https://github.com/ejbolts/Relay/blob/787cc06010ba9b74ebccfde6030968ea7758584d/docs/reviews/2026-12-24-app-review/CHANGES.md#c7-a-first-workout-that-counts).

## What changed and why

On a new exercise the first set is a warm-up, and **Add set** copied that. So a beginner's three sets were all saved as warm-ups: a first workout with **no sets and no volume**, and nothing on Home.

- **The set you add after that first warm-up is now a working set.** The first set is still a warm-up.
- **If an exercise only has warm-ups when you finish,** you can save them as working sets with one tap. The reminder also says how many entered sets you didn't tick.
- **A new cardio exercise starts with a set that counts,** so a first run can earn records. Before, it was saved as a warm-up you couldn't see.
- **"Add high rep set?" no longer asks about reps that are normal for you** on that exercise. It still asks when you type 100 instead of 10.
- **Settings now says what Default rest None does.** None is still the default.

## Before and after

The same three sets on a new account:

| Before: three warm-ups | After: one warm-up, two working sets |
| --- | --- |
| <img width="250" alt="Before: all three sets are marked W" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/workout-logger-first-exercise-before-390x844.jpg"> | <img width="250" alt="After: sets 1 and 2 count" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/workout-logger-first-exercise-after-390x844.jpg"> |
| <img width="250" alt="Before: no sets, no volume" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/finish-popup-first-workout-before-390x844.jpg"> | <img width="250" alt="After: 6 sets, 2,440 kg" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/finish-popup-first-workout-after-390x844.jpg"> |
| <img width="250" alt="Before: Home says no working sets logged yet" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/home-after-first-workout-before-390x844.jpg"> | <img width="250" alt="After: Home shows the sets per muscle" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/home-after-first-workout-after-390x844.jpg"> |

The reminder when an exercise only has warm-ups:

| 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- |
| <img width="250" alt="The reminder at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/finish-reminder-only-warm-ups-after-360x780.jpg"> | <img width="250" alt="The reminder at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/finish-reminder-only-warm-ups-after-390x844.jpg"> | <img width="250" alt="The reminder at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/40ae9bb61b194a5d4dd328a04f29bbad221855c8/app-review-2026-12-24/first-workout/finish-reminder-only-warm-ups-after-440x956.jpg"> |

## How it was checked

- A whole first workout on an empty sample account, before and after: 0 sets and no volume before, 6 sets and 2,440 kg now, the same on Home, Training and the profile.
- Calf raises at 25 repetitions asked 8 times in two workouts before, and once now.
- An independent reviewer found that the first version gave wrong cardio records and that two buttons were cut off with larger text. Both are fixed. Runs of 5 + 1 km and 10 + 1.2 km now give the right records, also in the partner's view in Train together.
- The reminder at 320 to 1440 px wide and up to 200 % text, supersets, bodyweight sets, a double tap, and finishing offline.
- Related web and native tests, typecheck, lint and build.

**To try it:** on a new account start an empty workout, add an exercise, log a set, tap Add set twice, and finish.

## Risks

- If you want two warm-ups on a new exercise, change the second one to a warm-up. The third set then copies it.
- A cardio exercise logged live now shows its sets in the calendar's day, as sessions from the cardio screen already do.
- Workouts you already saved don't change, and no border or badge can be lost.
- At 175 to 200 % text on narrow phones, a long popup title can run into the close button. That is older and in the shared popup header.

## Android and iOS

The two rules for new sets (strength and cardio) are in shared modules, so the app gets them with its next build. The rest is only on the web for now and is listed in `mobile/PARITY.md`.

_Suggestion, not tested on Android/iOS:_ add "Finish as working sets" as a third choice in the app's own alert.

Platforms: both for the new sets; web for the rest (mobile gap recorded in mobile/PARITY.md)

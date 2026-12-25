**Merge #681, #705 and #706 first** (#705 needs #682 and #686). This branch contains their commits, so nothing has to be settled by hand. It was also checked against all other open pull requests. Planned as [C5 in the review's change list](https://github.com/ejbolts/Relay/blob/726337ab5d254b9244c45173ed108c96a9cf8150/docs/reviews/2026-12-24-app-review/CHANGES.md#c5-your-next-reward-and-a-kinder-first-look).

## What changed and why

Your profile showed four empty badge slots and a **Collection** button, but not what you had or what comes next. A new person's Collection opened on a Christmas border marked "Out of reach".

- **Your profile now names your next reward,** with your photo in that border, how far you are and how many you've collected. Tap it to open the Collection there.
- **It is always a reward for turning up:** workouts, hours, tonnes, months of training or an open season. Never a heavier lift, a faster time, a distance or a streak, so nothing asks you to skip rest or train ill.
- **Only what you reach at your own pace:** the nearest one, at most about half a year away. A season is only named if you reach it with a week off and two rest days a week. If there is none, you just see how many you have.
- **A new Collection opens on First Steps.** Each level you have shows the next one.
- **The strength borders say what they wait for:** a men's or women's standard, with a link to choose it.
- **After a workout** the finish pop-up can show the reward it brought close: only without a record or a tip, from 80 %, and at most a month away.
- **Also fixed:** if you opened the Collection or the profile editor before your profile had loaded, it closed again by itself.

## Before and after

| | Before | After |
| --- | --- | --- |
| Your profile | <img width="250" alt="Before: badge slots and a Collection button" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/profile-regular-before-390x844.jpg"> | <img width="250" alt="After: Next: Regular, 43 of 50 workouts, 26 collected" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/profile-regular-after-390x844.jpg"> |
| A new person's Collection | <img width="250" alt="Before: opens on Christmas 2026" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/collection-new-before-390x844.jpg"> | <img width="250" alt="After: opens on First Steps, 0 of 5 workouts" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/collection-new-after-390x844.jpg"> |
| After a workout without a record | <img width="250" alt="Before: time, sets and volume" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/finish-regular-before-390x844.jpg"> | <img width="250" alt="After: also Next: Regular, 44 of 50 workouts" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/finish-regular-after-390x844.jpg"> |

The same row at other sizes and in dark:

| 360 x 780 | 440 x 956 | Dark |
| --- | --- | --- |
| <img width="250" alt="The profile at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/profile-regular-after-360x780.jpg"> | <img width="250" alt="The profile at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/profile-regular-after-440x956.jpg"> | <img width="250" alt="The profile in dark" src="https://raw.githubusercontent.com/ejbolts/Relay/f4941d94d938ad48e107153dc490cbf0c5448624/app-review-2026-12-24/next-reward/profile-regular-after-dark-390x844.jpg"> |

**Two layouts were compared** at 18 widths from 320 to 440 px. One sentence ("26 collected · Next: Regular, 43 / 50 workouts") broke into two lines on most phones as soon as the name was longer. The photo in the border with three short rows stays in place and shows what you'd get.

## How it was checked

- **The sample accounts:** New sees First Steps, Regular sees Regular (43 / 50 workouts), and Edge sees Iron Lady (6,081 / 7,300 t). Heavy has earned everything of this kind, so it just sees "47 collected". It says the same without signal.
- **Right after earning one:** the row counted First Steps about four seconds after the fifth workout. With no times logged there was then no next reward to see, so the limit was widened from three months to half a year. A test covers that case.
- **Eight simulated people over five years,** checked every two weeks: a reward was named in 86 to 105 of 131 checks. Of 108 rewards named, 105 were earned later. The other three were still in progress when the five years ended.
- **"With a week off and two rest days a week"** was checked for every possible season: up to 20 days to train, 60 days left, one to seven days of training a week. None is named that a week off would lose. An independent review had found that the first version broke this promise, so the rule is stricter now.
- **Opening the app:** about 0.1 KB more script before Home, as the rule loads afterwards, and no new request. On the account with 1,652 workouts Home opened in 457 ms, and in 404 ms before. Single runs took 324 to 583 ms, so that is within the variation. The rule itself takes about 1 ms.
- The rows on the profile and in the pop-up stay in one piece from 320 to 440 px. Only a very long name with a very long count puts the count on its own line, at 320 px. Also looked at up to 1440 px, in dark and at 200 % text.
- 211 related tests, typecheck for web and native, and lint. 74 of the closest tests also pass with all other open pull requests merged in.

**To try it:** open your profile and tap the row under your badges. Then finish a workout without a record while a reward is nearly there.

## Risks

- The name can change when another reward comes nearer. That is meant.
- The row counts as the Collection does, so workouts you add for days long past may not all count.
- For a few seconds after a workout the row still shows the count from before it. Offline it does so until the phone is connected again, while the finish pop-up already counts the workout.
- At 200 % text the badge row and the name above it are cut off on a phone. That is older, and this change doesn't make it worse.
- No reward is added, changed or taken away.

## Android and iOS

The rule is in a shared module (`frontend/src/nextReward.ts`). The native app doesn't show it yet, which is listed in `mobile/PARITY.md`.

_Suggestion, not tested on Android/iOS:_ the same row fits under the badges on the app's own profile.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

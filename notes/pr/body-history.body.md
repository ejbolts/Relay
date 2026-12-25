**Merge #679, #698, #699 and #717 first** (#699 contains #680). They are already merged into this branch, so nothing has to be settled by hand. No server change and no migration. Planned as [A13 in the review's change list](https://github.com/ejbolts/Relay/blob/3d1752331746f56484c8526803eaf32453b26307/docs/reviews/2026-12-24-app-review/CHANGES.md#a13-body-history-that-belongs-to-the-app).

## What changed and why
Home showed every weight loss in green, also for someone who wants to gain. Now a weight change is green only when it goes towards your goal. Otherwise it is grey, never red. Home, Body's history and the weekly review use the same rule.

| Your goal | Green | Grey |
| --- | --- | --- |
| Lose or gain | the weight goes that way | the other way, or going on after the goal is reached |
| Keep a range | coming back to it, or closer to it on the same side | inside the range, leaving it, or falling out on its other side |
| No goal | never | always |

A loss is also grey when Relay would not say "Goal reached" for it (#717): it ends below 60 kg (50 kg if your profile says female), goes more than 3% past the goal, or was faster than about 1% a week. Coming back into a range you want to keep follows the same limits, down to the range's own lower end. Both use the same check. Gaining from a low weight can still be green.

The arrow's label no longer says "opposite to weight-loss goal". It says how much the weight changed, and only names the goal when the change goes towards it. Home shows its colour at once, from the goals saved on your phone.

Body's check-in history also has a tidier table, in the app's own colours. This year's rows no longer repeat the year. "Body fat is an estimate" is said once, below the table. On very narrow phones or with large text, each row's values stand below each other, so nothing overlaps.

| Size | Body, before | Body, after | Home with a goal to gain, before | After |
| --- | --- | --- | --- | --- |
| 360 x 780 | <img width="250" alt="Before: green and red changes, the year and the word estimate in every row" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-before-360x780.jpg"> | <img width="250" alt="After: a green or grey change per row, the estimate said once below the table" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-after-360x780.jpg"> | <img width="250" alt="Before: a loss is green although the goal is to gain" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/home-gain-before-360x780.jpg"> | <img width="250" alt="After: the same loss is grey" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/home-gain-after-360x780.jpg"> |
| 390 x 844 | <img width="250" alt="Before: green and red changes, the year and the word estimate in every row" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-before-390x844.jpg"> | <img width="250" alt="After: a green or grey change per row, the estimate said once below the table" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-after-390x844.jpg"> | <img width="250" alt="Before: a loss is green although the goal is to gain" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/home-gain-before-390x844.jpg"> | <img width="250" alt="After: the same loss is grey" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/home-gain-after-390x844.jpg"> |
| 440 x 956 | <img width="250" alt="Before: green and red changes, the year and the word estimate in every row" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-before-440x956.jpg"> | <img width="250" alt="After: a green or grey change per row, the estimate said once below the table" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-after-440x956.jpg"> | <img width="250" alt="Before: a loss is green although the goal is to gain" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/home-gain-before-440x956.jpg"> | <img width="250" alt="After: the same loss is grey" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/home-gain-after-440x956.jpg"> |

| Dark theme, before | Dark theme, after | With text at 150% |
| --- | --- | --- |
| <img width="250" alt="Before: green and red changes, the year and the word estimate in every row" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-dark-before-390x844.jpg"> | <img width="250" alt="After: a green or grey change per row, the estimate said once below the table" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-lose-dark-after-390x844.jpg"> | <img width="250" alt="Each row puts the date, the weight and the body fat below each other" src="https://raw.githubusercontent.com/ejbolts/Relay/d6496e6413036491b8726e8de9a63a48c40b7c53/app-review-2026-12-24/body-history/history-large-text-after-390x844.jpg"> |

## How it was checked
- Before and after at three phone sizes, light and dark, for losing, gaining, keeping a range and no goal.
- In the running app: setting, changing and removing a goal changes Home's colour, also after a reload.
- The table at eight widths and six text sizes, in kilograms and pounds. No values overlap.
- New tests cover the rule, low, fast and far losses, both sides of a range, Home, the weekly review and the table.
- An independent reviewer went through it twice and recommends merging. The faults found are fixed: a loss that fell out of the range on the other side was green, and so was a change shown as "0.0 kg". An outside review then found that 7 kg overnight into a range was green; now it is grey, with two tests that fail without the change. Home opens as fast as before, and the colour was right on the first picture in 15 of 15 reloads.

**To try it:** with a month of check-ins that show a loss, set a goal to gain on Body and look at the body weight card on Home. The loss is grey. Change the goal to lose: it turns green.

## Risks
- Someone who liked the red for a change away from the goal now sees grey.
- Relay knows no heights. A tall person can be too light above 60 kg and still see green, and a small man who is healthy at 58 kg sees grey.
- Without a sex in the profile, 60 kg counts.
- A fast loss turns grey for some weeks, also when one much too high check-in made it look fast. Correcting that check-in brings the colour back.
- On a new phone the change on Home stays grey until you open Body or open Relay again.

## Android and iOS
_Suggestion, not tested on Android/iOS:_ the app's Home cards still show every loss in green. The rule it needs is shared and ready (`monthChangeTowardsGoal`). Its history already uses the shared rule, so its arrow turns neutral in the same cases and its label judges less. The app does not pass the sex yet, so 60 kg counts for everybody there. It still shows red. All of this is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

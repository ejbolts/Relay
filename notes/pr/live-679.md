Can be merged on its own, in any order. Planned as [C11 in the review's change list](`` https://github.com/ejbolts/Relay/blob/eba510f56c445ec7c84550f88884f13eb6969a29/docs/reviews/2026-12-24-app-review/CHANGES.md#c11-a-weekly-review-that-is-fair-to-lighter-weeks). ``

## What changed and why

The weekly review marked every "less" in red, so a planned easy week, a holiday or a week that has only just begun read as a failure: "−3 workouts, −39 sets, −12.5 t". It also never looked at whether a training block had marked that week as a deload.

- **Less is grey**, still with its minus sign. More stays green.
- **A planned deload week says so:** "Deload week. Lighter on purpose." The second sentence only shows when sets and volume really were lower.
- **A change in body weight is green only when it moves towards that week's goal**, to lose or to gain.
- **Record names and dates are no longer cut** on narrow phones, and with large text the rows wrap instead of overlapping.
- The link to all records is named after the screen it opens, **Exercises**.

## Pictures

| A planned deload week, 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- |
| **Before** &lt;img width="250" alt="Before: a planned deload week with every number in red" src="``` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-deload-light-before-360x780.jpg"&gt; ``` | **Before** &lt;img width="250" alt="Before: a planned deload week with every number in red" src="```` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-deload-light-before-390x844.jpg"&gt; ```` | **Before** &lt;img width="250" alt="Before: a planned deload week with every number in red" src="````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-deload-light-before-440x956.jpg"&gt; ````` |
| **After** &lt;img width="250" alt="After: the deload week says it was lighter on purpose, numbers in grey" src="`````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-deload-light-after-360x780.jpg"&gt; `````` | **After** &lt;img width="250" alt="After: the deload week says it was lighter on purpose, numbers in grey" src="``````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-deload-light-after-390x844.jpg"&gt; ``````` | **After** &lt;img width="250" alt="After: the deload week says it was lighter on purpose, numbers in grey" src="```````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-deload-light-after-440x956.jpg"&gt; ```````` |

| A week that has just begun, before | After | 200% text, before | After |
| --- | --- | --- | --- |
| &lt;img width="250" alt="Before: the running week in red" src="````````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-this-week-light-before-390x844.jpg"&gt; ````````` | &lt;img width="250" alt="After: the running week in grey, weight towards the goal in green" src="`````````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-this-week-light-after-390x844.jpg"&gt; `````````` | &lt;img width="250" alt="Before: numbers broken into single digits at 200% text" src="``````````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-text-200-light-before-390.jpg"&gt; ``````````` | &lt;img width="250" alt="After: readable tiles and rows at 200% text" src="```````````` https://raw.githubusercontent.com/ejbolts/Relay/f1fc611de3e4438d57c87694071e8532966210a0/app-review-2026-12-24/weekly-review/engagement-weekly-review-text-200-light-after-390.jpg"&gt; ```````````` |

## How it was checked

- Tests cover a lighter week, a deload week, the weeks after a deload ends, and goals to lose, gain and keep. The related frontend and mobile tests pass.
- Opened in the running app with sample accounts at 320 to 440 px in steps of 10 and at 1440 px, in light and dark, and with text at 130% and 200%.
- An independent review asked for four fixes (large text, the wording of a deload week that was not lighter, goals replaced during the week, and colours while offline). All four are in.

**To try it:** end a training block and choose **Deload week first**, then open the weekly review from Notifications and step to that week.

## Risks

Low: display rules only, no server change and no stored data. The finish popup uses the same two colours, so its grey and green are slightly darker in light mode.

After a goal is reached, further loss is grey here but still marked as good in Body's own history. A later pull request gives both the same rule.

## Android and iOS

_Suggestion, not tested on Android/iOS._ The native weekly review gets the grey through the shared rule. It still needs its training blocks and weight goals passed in for the deload line and the weight's colour. Recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

---

---
_Generated by [Claude Code](https://claude.ai/code)_

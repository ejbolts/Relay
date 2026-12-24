Can be merged on its own, in any order. Planned as C11 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

The weekly review marked every "less" in red, so a planned easy week, a holiday or a week that has only just begun read as a failure: "−3 workouts, −39 sets, −12.5 t". It also never looked at whether a training block had marked that week as a deload.

- **Less is grey**, still with its minus sign. More stays green.
- **A planned deload week says so:** "Deload week. Lighter on purpose." The second sentence only shows when sets and volume really were lower.
- **A change in body weight is green only when it moves towards that week's goal**, to lose or to gain.
- **Record names and dates are no longer cut** on narrow phones, and with large text the rows wrap instead of overlapping.
- The link to all records is named after the screen it opens, **Exercises**.

## Pictures

10 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/weekly-review`, which shows them with this text.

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


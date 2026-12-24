Can be merged on its own, in any order. Planned as [A2 in the review's change list](https://github.com/ejbolts/Relay/blob/ac1c133409b1b103fbfe05ad625fa070ff37274f/docs/reviews/2026-12-24-app-review/CHANGES.md#a2-lighter-sets-keep-their-own-weight).

## What changed and why

You did 100 kg once and then 90, 90. Next time a planned day suggested 100, 100, 100. Lighter back-off sets came back at the top weight, and ticking a set wrote its numbers over the next one.

- **Starting a day:** a set takes the target weight only if the same set was at that day's heaviest weight last time. Otherwise it keeps its own weight and reps.
- **Ticking a set:** its weight moves on to the next set only when both were suggested the same weight, and its reps only when those were the same too. "+2.5 kg on the first of three equal sets" still moves all three.

| Last time | Before | Now |
| --- | --- | --- |
| 100x8, 90x10, 90x10 | 100x8, 100x10, 100x10 | 100x8, 90x10, 90x10 |
| 120x12, 140x10, 160x8 | 160x10, 160x10, 160x8 | 120x12, 140x10, 160x8 |
| 225, 205, 205 lb | 225, 225, 225 lb | 225, 205, 205 lb |

## Before and after

The same history on both sides: 100x8, 90x10, 90x10.

| Before, 390 x 844 | After, 390 x 844 | After, 360 x 780 | After, 440 x 956 |
| --- | --- | --- | --- |
| <img width="250" alt="A workout started with 100 kg on all three sets" src="https://raw.githubusercontent.com/ejbolts/Relay/ef0950248c2c14eb028526f4fe99903a2509e34b/app-review-2026-12-24/back-off/logger-back-off-start-before-390x844.jpg"> | <img width="250" alt="The same workout started with 100, 90 and 90 kg" src="https://raw.githubusercontent.com/ejbolts/Relay/ef0950248c2c14eb028526f4fe99903a2509e34b/app-review-2026-12-24/back-off/logger-back-off-start-after-390x844.jpg"> | <img width="250" alt="100, 90 and 90 kg at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/ef0950248c2c14eb028526f4fe99903a2509e34b/app-review-2026-12-24/back-off/logger-back-off-start-after-360x780.jpg"> | <img width="250" alt="100, 90 and 90 kg at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/ef0950248c2c14eb028526f4fe99903a2509e34b/app-review-2026-12-24/back-off/logger-back-off-start-after-440x956.jpg"> |

| Top set ticked at 102.5 kg, before: set 2 becomes 102.5x8 | After: set 2 stays at 90x10 |
| --- | --- |
| <img width="250" alt="Set 2 changed to 102.5 kg" src="https://raw.githubusercontent.com/ejbolts/Relay/ef0950248c2c14eb028526f4fe99903a2509e34b/app-review-2026-12-24/back-off/logger-back-off-top-set-ticked-before-440x956.jpg"> | <img width="250" alt="Set 2 stays at 90 kg" src="https://raw.githubusercontent.com/ejbolts/Relay/ef0950248c2c14eb028526f4fe99903a2509e34b/app-review-2026-12-24/back-off/logger-back-off-top-set-ticked-after-440x956.jpg"> |

## How it was checked

An independent reviewer simulated 70,000 sessions on the old and the new rule and counted what a person has to retype. For somebody who repeats last time, per 100 sets:

| Session | Wrong weight, before | now | Wrong reps, before | now |
| --- | --- | --- | --- | --- |
| Straight sets, falling reps | 1 | 1 | 48 | 2 |
| Top set and back-offs | 25 | 0 | 26 | 0 |
| Working up to a top set | 83 | 1 | 79 | 0 |
| Drop sets | 19 | 1 | 34 | 3 |

- The review found one wrong case, equal weights in pounds where one came from an import (stored a fraction of a gram apart). It is fixed, and its test fails without the fix.
- "Finish exercise" after only the top set saves the open sets as shown. In 4,000 simulated back-off sessions the old suggestions stored a best that was never lifted 2,652 times; now none.
- In the running app: two phones on one account, a reload, and finishing the workout; all stored the right sets.
- 38 tests of the rule, plus the related web, server and native tests. No existing web test changed. Four native tests state the new numbers.

**To try it:** in a split with a rep range, finish a day with 100, 90, 90 and start the same day again.

## Risks

- Two people type more than before: someone who wants today's top weight on every set although they went lighter last time, and someone who lowers every set by the same amount. Once is enough, the next workout starts from it.
- After one bad day the lighter last set comes back lighter. Typing it once repairs it.
- The workout in progress remembers what each set was suggested. Older versions ignore that field, and it is never part of a saved workout.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets the rule from the shared files, and no native code changed. Worth a look on a phone: start a day with back-off sets and tick the top set.

Platforms: both

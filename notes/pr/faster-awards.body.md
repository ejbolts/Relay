Can be merged on its own. The coming change to the reward rules builds on it, so merging this one first keeps that one small. Planned as [B8 in the review's change list](https://github.com/ejbolts/Relay/blob/370eed2cdae24fbc93ba2d7448e4a91d080e7e1d/docs/reviews/2026-12-24-app-review/CHANGES.md#b8-a-long-history-is-read-once-for-all-awards).

## What changed and why

With years of training, every page that shows awards read the whole history again. A kept copy existed, but it was counted as several times its real size, judged too big and thrown away.

- The copy is counted properly and kept (its 3 MB limit is unchanged).
- The database adds up the kilos instead of sending every set.
- The warning before a delete only reads the exercises of that workout again.

**No requirement changes. Everybody keeps the same borders and badges, with the same dates.** The kilos behind Whale Lifter and Million Kilo Club are rounded to a gram, so the order in which they are added can no longer matter. Somebody up to half a gram short of a target now counts as on it.

## Measurements

Server processor time for an account with 1,650 workouts, median of 9 rounds, old and new taking turns on the same busy test machine. Trust the ratios more than the single numbers; this is not the real server.

| | Before | After |
| --- | --- | --- |
| Looking for new unlocks | 400 ms | 290 ms |
| Then opening the Collection | 500 ms | 40 ms |
| "Checking awards…" before a delete | 1,340 ms | 800 ms |

An account with three months of training was quick before and stays so.

| Collection, before | After: looks the same, arrives sooner | Delete warning, before | After |
| --- | --- | --- | --- |
| <img width="250" alt="Collection before" src="https://raw.githubusercontent.com/ejbolts/Relay/4315d89638eea7c063be66c4a04390e7a60e059e/app-review-2026-12-24/faster-awards/profile-collection-borders-before-390x844.jpg"> | <img width="250" alt="Collection after, unchanged" src="https://raw.githubusercontent.com/ejbolts/Relay/4315d89638eea7c063be66c4a04390e7a60e059e/app-review-2026-12-24/faster-awards/profile-collection-borders-after-390x844.jpg"> | <img width="250" alt="Delete warning before" src="https://raw.githubusercontent.com/ejbolts/Relay/4315d89638eea7c063be66c4a04390e7a60e059e/app-review-2026-12-24/faster-awards/training-delete-warning-before-390x844.jpg"> | <img width="250" alt="Delete warning after, unchanged" src="https://raw.githubusercontent.com/ejbolts/Relay/4315d89638eea7c063be66c4a04390e7a60e059e/app-review-2026-12-24/faster-awards/training-delete-warning-after-390x844.jpg"> |

## How it was checked

A mistake here would take away something a person earned, so old and new code were compared twice, with two separately written generators:

- **320 random accounts** by the builder, 182 of them exactly on 200 or 1,000 tonnes: no difference.
- **216 accounts** by an independent reviewer on the final version: 34,470 rewards with their date and workout, none lost and none moved; 3,902 delete warnings, none missing a reward; 832 real deletes, each taking exactly what the warning said.
- The review found one fault, a delete warning that could fail if a save landed at the same moment. It is fixed, and a test now changes the data after every single read of the check.
- 15 deliberate mistakes in the code are all caught by the tests.

**To try it:** open **Profile > Collection** with a long history, then delete a workout in **Training** and read the warning.

## Risks

Rewards depend on this code; that is why the old way of counting stays in the tests as the reference. A history of more than about 2,400 workouts is still too big for the kept copy and is read twice, as today.

## Android and iOS

_Suggestion, not tested on Android/iOS._ The native app reads the same answers, so it gains without an update.

Platforms: both (server only)

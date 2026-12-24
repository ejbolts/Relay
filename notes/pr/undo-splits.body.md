**Merge #697 first.** This branch contains its commits. Planned as [D2 in the review's change list](https://github.com/ejbolts/Relay/blob/4b6859486e8abdbc8d33b09a94dbd708aee0533d/docs/reviews/2026-12-24-app-review/CHANGES.md#d2-undoing-an-import-never-breaks-home).

## What changed and why

Import a training history, put one of its exercises in a split, then undo the import: from then on **Home and Splits fail to load, on every device**, and nothing in the app repairs it. The undo deleted an exercise the split still used. This fault is in the live app too.

- **The undo keeps every exercise you use** in a split, a workout type, your machine settings, matched machine weights or a workout in progress.
- **Accounts that already have the fault open again.** The split shows without the lost exercise, and you can edit, copy and start it. The lost exercise itself can't be brought back: only its number was left.
- **The confirmation says one thing more:** borders and badges that need the import go too. They come off your profile at once now, as they do when you delete a single workout. Before, friends could still see them until you opened the app again.

## Before and after

One account, broken by the old version and then opened with each:

| Before | After |
| --- | --- |
| <img width="250" alt="Before: Home cannot load" src="https://raw.githubusercontent.com/ejbolts/Relay/ae04cfe8c81bfc6002231a3daddffa668db51520/app-review-2026-12-24/undo-splits/home-broken-split-before-390x844.jpg"> | <img width="250" alt="After: Home opens, with the split's other exercise" src="https://raw.githubusercontent.com/ejbolts/Relay/ae04cfe8c81bfc6002231a3daddffa668db51520/app-review-2026-12-24/undo-splits/home-broken-split-after-390x844.jpg"> |

The confirmation:

| Before, 390 x 844 | After, 390 x 844 | After, 360 x 780 | After, 440 x 956 |
| --- | --- | --- | --- |
| <img width="250" alt="Before: the confirmation" src="https://raw.githubusercontent.com/ejbolts/Relay/ae04cfe8c81bfc6002231a3daddffa668db51520/app-review-2026-12-24/undo-splits/undo-dialog-before-390x844.jpg"> | <img width="250" alt="After: the confirmation with one more sentence" src="https://raw.githubusercontent.com/ejbolts/Relay/ae04cfe8c81bfc6002231a3daddffa668db51520/app-review-2026-12-24/undo-splits/undo-dialog-after-390x844.jpg"> | <img width="250" alt="After, 360 x 780" src="https://raw.githubusercontent.com/ejbolts/Relay/ae04cfe8c81bfc6002231a3daddffa668db51520/app-review-2026-12-24/undo-splits/undo-dialog-after-360x780.jpg"> | <img width="250" alt="After, 440 x 956" src="https://raw.githubusercontent.com/ejbolts/Relay/ae04cfe8c81bfc6002231a3daddffa668db51520/app-review-2026-12-24/undo-splits/undo-dialog-after-440x956.jpg"> |

## How it was checked

- Six new server tests: four ways an exercise can be in use, an account broken by the old version, and a worn border and pinned badge after an undo. All fail without this change.
- An independent reviewer read a broken account through 23 addresses, exported and restored it, and looked at it as a friend: all work. Editing the split, also as an older app does, loses nothing else.
- The reviewer looked for every place that stores an exercise and found no other that an undo or a merge leaves broken.
- The undo is as fast as #697 made it: 2,123 database queries instead of 2,120 for 600 sessions.

**To try it:** import a CSV with an exercise Relay doesn't know, add that exercise to a split, then open Settings > Data & connections > Import history and undo the import. Home and Splits still open.

## Risks

Low. An undo can keep an exercise that it removed before, and it does not say so. No database change.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ open Home and Splits after such an undo, and read the confirmation. The fix is on the server, and the sentence comes from a shared file.

Platforms: both

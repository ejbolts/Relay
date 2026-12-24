Can be merged on its own, in any order. Planned as [D5 in the review's change list](https://github.com/ejbolts/Relay/blob/f7076f05d8c61750146a87e6358b06c9e2edb95d/docs/reviews/2026-12-24-app-review/CHANGES.md#d5-restoring-a-backup-never-shares-more-than-now).

## What changed and why

Restoring an old backup also restored who could see your profile. Someone who had made their profile private since then was **public again after a restore**, body weight and notes included, and nothing said so. This fault is in the live app.

- **A restore never shares more than you share now.** For each choice (who can see the profile, body weight, measurements, notes, goals, machine photos, online status, live workouts), the stricter of today's and the backup's counts.
- **The confirmation says so when it matters:** "This backup is from when you shared more. What you keep private now stays private."
- **It also says when you will share less:** "You shared less back then, so your profile will share less again." That happened before too, without a word.
- Friends, blocks and notifications were never part of a backup and stay as they are.

## Before and after

| Before, 390 x 844 | After, 390 x 844 | When you will share less |
| --- | --- | --- |
| <img width="250" alt="Before: nothing about sharing" src="https://raw.githubusercontent.com/ejbolts/Relay/e353a490af7e5e9a2ccb9c96ec3d46dcff17f3d0/app-review-2026-12-24/restore-privacy/account-restore-before-390x844.jpg"> | <img width="250" alt="After: what is private now stays private" src="https://raw.githubusercontent.com/ejbolts/Relay/e353a490af7e5e9a2ccb9c96ec3d46dcff17f3d0/app-review-2026-12-24/restore-privacy/account-restore-after-390x844.jpg"> | <img width="250" alt="After: your profile will share less again" src="https://raw.githubusercontent.com/ejbolts/Relay/e353a490af7e5e9a2ccb9c96ec3d46dcff17f3d0/app-review-2026-12-24/restore-privacy/account-restore-less-shared-after-390x844.jpg"> |

| After, 360 x 780 | After, 440 x 956 |
| --- | --- |
| <img width="250" alt="After, 360 x 780" src="https://raw.githubusercontent.com/ejbolts/Relay/e353a490af7e5e9a2ccb9c96ec3d46dcff17f3d0/app-review-2026-12-24/restore-privacy/account-restore-after-360x780.jpg"> | <img width="250" alt="After, 440 x 956" src="https://raw.githubusercontent.com/ejbolts/Relay/e353a490af7e5e9a2ccb9c96ec3d46dcff17f3d0/app-review-2026-12-24/restore-privacy/account-restore-after-440x956.jpg"> |

## How it was checked

- Tests for a stranger, a friend, a former friend, a blocked member and an administrator, for each way of sharing, and for accounts that never chose.
- In the running app with three months and five years of sample data: before, the profile was public again; now it stays private.
- An independent reviewer went through all eight sharing choices, a real backup from the live version 1.4.2, and a restore refused at five different points. They found that a tampered backup could still switch sharing on, and that sharing less was not announced. Both are fixed, with tests.

**To try it:** share your profile, download a backup in Settings > Data, make the profile private, then restore the backup.

## Risks

Low. No change to stored data or to the backup file. Older apps are protected too; they only miss the extra lines.

**For the server's owner:** someone who restored an old backup before this update may still share more than they think. This is not changed for them, because the server can't tell whether they want it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ restore an older backup and open the profile as a friend. The app gets the same protection from the server; its confirmation doesn't have the extra line yet (recorded in `mobile/PARITY.md`).

Platforms: both (the lines in the confirmation: web, mobile gap recorded in mobile/PARITY.md)

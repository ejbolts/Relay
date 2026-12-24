Can be merged on its own, in any order. Planned as [B7 in the review's change list](https://github.com/ejbolts/Relay/blob/7c05c677a3f017d31dafccf29082dc1e160d8b57/docs/reviews/2026-12-24-app-review/CHANGES.md#b7-only-the-exercise-that-changed-is-worked-out-again).

## What changed and why

Saving one cardio session worked out every record of every exercise again: about half a second of server work for somebody with five years of training. An exercise's records depend only on its own sets, and saving a workout already uses that. Now these do too:

- saving a cardio session and correcting its distance, time or other figures
- merging or deleting a machine photo
- reading the records of one exercise or one workout

Changing calories rebuilds nothing, because no record reads them. Unit changes, imports, weigh-ins and archiving still rebuild everything.

**Two faults fixed on the way, both also on `develop`:**

- Deleting the reference machine of an exercise when no workout uses it left old records behind.
- If another device merged an exercise at the same moment, a cardio save failed and nothing was saved. It now saves to the merged exercise. Changes that rebuild only part of the records take the database's write lock before they read, so they cannot rebuild the wrong exercise.

## Measurements

Server processor time per request, median of 7 rounds, old and new taking turns on the same busy test machine. Trust the ratios more than the single numbers; this is not the real server.

| | 1,650 workouts, before | After | Three months, before | After |
| --- | --- | --- | --- | --- |
| Save a cardio session | 507 ms | 19 ms | 30 ms | 14 ms |
| Change its distance | 534 ms | 23 ms | 34 ms | 19 ms |
| Change its calories | 512 ms | 15 ms | 32 ms | 14 ms |

These were taken before the lock was added. The reviewer measured the finished version separately: about 13 to 19 ms instead of 620 to 650.

**What this does not speed up:** after a cardio save the app still reads the whole list of records again, so the screen gains less than the save does. Deleting a workout got a little slower on the server in the reviewer's runs with the long history (60 and 56 ms before, 91 and 61 after).

## How it was checked

A mistake here would leave a wrong record on somebody's profile, so the short way was compared with a full rebuild again and again:

- The new tests replay random histories with merged and converted machines, kilos and pounds, blocks, weigh-ins, assisted lifts and cardio inside workouts. 170 more random histories were run once, without a difference.
- An independent reviewer wrote a second comparison: 855 changes over 21 accounts, no difference, and 1,811 reads equal to `develop`.
- The review found a real fault: two devices at the same moment could leave wrong records for good. That is fixed. There are now 8 tests in which the second device's request lands exactly in between, and undoing any one of the six fixes makes its test fail.
- Two devices on a real server: 60 rounds by the builder and 30 by the reviewer, no wrong record and no failed save. `develop` had 16 failed answers in 40 rounds.

**To try it:** in **Training > Sessions**, log two runs, the second one longer. The records message appears as before.

There are no screenshots because nothing on screen changes. The same steps were run in the app on both versions at 390 x 844 and showed the same records.

## Risks

- A record missed by a short rebuild would stay wrong until that exercise is saved again or everything is rebuilt. The random tests are there to catch that.
- Not fixed here, also on `develop`, and nothing wrong is stored: the list of workouts, or an edit of a workout, can answer with an error if another device changes the same data in that instant. The next try works.

## Android and iOS

_Suggestion, not tested on Android/iOS._ The native app uses the same requests, so its cardio saves gain without an update.

Platforms: both (server only)

**Merge #691 first.** This branch contains its commits. Without it, a server too busy for an automatic save would not try that save again. Planned as [D18 in the review's change list](https://github.com/ejbolts/Relay/blob/2092951cf66d6486835942bdad1187bf2e91da32/docs/reviews/2026-12-24-app-review/CHANGES.md#d18-a-refused-save-never-stops-half-way).

## What changed and why

Three things were saved in two steps. A server too busy for the second step left them half done. Each is one save now, and files are only deleted after it.

- **Restoring a full backup** could leave the account without its personal records.
- **Tidying up old safety backups** could leave one in the list whose files were gone.
- **A forgotten workout that Relay saves for you** could stay live for friends, without a notice to its owner.

Two more things about restoring:

- **A failed restore leaves nothing behind** and never pushes out an older safety backup, also with a full disk or a database that stays busy.
- **A full disk is no longer blamed on the backup file.** Before, the answer could be "This file is not a Relay archive, or it is damaged."

There are no pictures, because nothing visible changes.

## How it was checked

- An independent reviewer refused a restore at each of its 169 statements, as "busy" and as "disk full", and an automatic save at each of its 33. Everything was as before or complete.
- They also filled a real, very small disk at the upload, the safety backup, the photos, the rows and the final save. No row, photo or backup file changed, and the next restore worked.
- The reviewer found two faults in an earlier version, both fixed with tests that failed before: a refused last step left photos and an extra safety backup behind, and several refused tries could push out older safety backups.
- While an account with 1,652 workouts was restored, another member's 842 saves all succeeded.
- 48 related server tests pass here, and 85 together with #696, #707, #708 and #710.

**To try it:** Settings > Data & connections > Full backup. Download one, log a workout, then restore the backup. Workouts, records and photos are back as they were.

## Risks

- While a long history is restored, other people's saves wait once for up to about 1.6 seconds. Before, they waited 0.9 seconds and then 0.4 to 0.6 (1,652 workouts, busy machine).
- With a full disk, the clear message only shows when the rows can't be stored. At the upload, the photos or the last step it is still "Request failed (500)". Nothing is lost in any of these cases.
- Stopping the server in the middle of a restore was not tried.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ restore a backup on the web and check that the phone loads its workouts again.

Platforms: both (server only)

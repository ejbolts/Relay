**Merge #691 first.** This branch contains its commits. Without it, a server too busy for an automatic save would not try that save again. Merging #691 alone is not enough: the gap described under "Found by a later outside review" is there too and is only closed here. Planned as D18 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

Three things were saved in two steps. A server too busy for the second step left them half done. Each is one save now, and files are only deleted after it.

- **Restoring a full backup** could leave the account without its personal records.
- **Tidying up old safety backups** could leave one in the list whose files were gone.
- **A forgotten workout that Relay saves for you** could stay live for friends, without a notice to its owner.

Two more things about restoring:

- **A failed restore leaves nothing behind** and never pushes out an older safety backup, also with a full disk or a database that stays busy.
- **A full disk is no longer blamed on the backup file.** Before, the answer could be "This file is not a Relay archive, or it is damaged."

### Found by a later outside review

- **What could happen:** a restore first copies the account ("Before restore") and then replaces it. If another device of the same account saved a workout in between, Relay answered "saved", but the workout was in neither the account nor a backup.
- **What happens now:** when Relay is about to replace the data, with all other saves held back, it checks that the copy is still exact. If not, it makes a new copy and tries again, up to five times. If the account still keeps changing, it restores nothing and says so. Photos are prepared before the copy now, so there is little time in between.
- **What counts as a change:** every table and column a restore replaces: workouts, cardio, weigh-ins, exercises, photos, the plan, settings, imports and rewards. Other members' saves don't count.
- **How it was checked:** the review's test and five of the new ones failed before and pass now. For one minute a second device saved all the time while the account was restored again and again: before, 6 of 96 saves were lost; now none of 81. All 1,889 server tests passed on GitHub with this change.

There are no pictures, because nothing visible changes.

## How it was checked

The first four points are from before the later change above.

- An independent reviewer refused a restore at each of its 169 statements, as "busy" and as "disk full", and an automatic save at each of its 33. Everything was as before or complete.
- They also filled a real, very small disk at the upload, the safety backup, the photos, the rows and the final save. No row, photo or backup file changed, and the next restore worked.
- The reviewer found two faults in an earlier version, both fixed with tests that failed before: a refused last step left photos and an extra safety backup behind, and several refused tries could push out older safety backups.
- While an account with 1,652 workouts was restored, another member's 842 saves all succeeded.
- 48 related server tests pass here, and 85 together with #696, #707, #708 and #710.

**To try it:** Settings > Data & connections > Full backup. Download one, log a workout, then restore the backup. Workouts, records and photos are back as they were.

## Risks

- While a long history is restored, other people's saves wait once for up to about 1.6 seconds. Before, they waited 0.9 seconds and then 0.4 to 0.6 (1,652 workouts, busy machine).
- With a full disk, the clear message only shows when the rows can't be stored. At the upload, the photos or the last step it is still "Request failed (500)". Nothing is lost in any of these cases.
- The later check adds nothing to that wait: 1.2 to 1.9 seconds before and 1.3 seconds after, measured side by side. Rows are only compared when somebody saved in between, mostly before the wait begins. That takes about 0.1 seconds.
- A saved workout that a restore replaces is in the "Before restore" copy on the server, not in the account. Only the server's administrator can get it from there.
- Comments and reactions are in no backup. Those on a workout the restore removes go with it, as before.
- Stopping the server in the middle of a restore was not tried.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ restore a backup on the web and check that the phone loads its workouts again.

One line of `CardioScreen.tsx` is the same as in #692. It only keeps a test from failing after it has ended.

Platforms: both (server only)


---
🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

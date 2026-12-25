**Merge #714 first.** This branch contains its commits. #683 changes the same delete functions: it merges without a conflict, and the tests pass with both. Server only, no screen changes. Planned as {{plan:E3|E3 in the review's change list}}.

## What changed and why

Deleting an account deletes its photos. One case was missed: a photo that was saved **at the same moment**, for example from a second phone.

The server first wrote down which photos to delete, then waited for its turn to save, then deleted. A photo saved during that wait was not on the list. Its entry was deleted, but its files stayed on the server, and nobody could find or delete them in the app any more.

The server now makes that list when it is its turn and nobody else can save. This covers:

- **Deleting an account:** profile, machine and workout photos, and photos from a backup being restored at that moment.
- **Deleting a workout or the sample data:** a workout photo added at that moment.
- **Replacing or removing a profile photo on two devices at once:** the photo in between is deleted too.
- **The smaller copies:** the server makes one the first time someone opens an older photo. If the photo is deleted meanwhile, the copy goes too, and the answer is "not found". Until now it could be a server error.

When an account is linked to YouTube, its files are now deleted before the server waits for Google (up to 15 seconds), not after.

**The opposite order was already right:** if the account, workout or exercise is gone before the photo is saved, the upload removes its files. Tests now guard this as well.

A normal upload gives the same answer as before and waits no longer.

## How it was checked

- **21 new tests** force each order of the two requests, without relying on luck. 14 of them fail without this change. The other 7 are the opposite order.
- The tests for uploads, restores and deletes also check that a friend's photos are all still there.
- **A real server with sample accounts,** 60 rounds of uploading on one device while deleting the account on another, with other saves going on: before, 21 files were left without an owner; now none.
- 406 related tests in 17 files (photos, backups, sign-in, imports, training together, YouTube), ruff and the release checks.
- Merged with #677, #683, #696, #697, #706, #707, #708, #709, #715, #716 and #725: no conflict, and the photo tests pass.

**To try it:** there is nothing new to see. Add a photo to a workout and delete the workout: its files leave the folder `machine-photos` in the data folder, as before. The case fixed here needs two devices within the same second.

## Risks

- **Files left behind earlier stay.** There is no clean-up job, and this change doesn't add one. The admin page shows the size of the whole photo folder and the size per account, but not files without an owner. Finding them means comparing the folder with the database by hand.
- If the server is switched off in the middle of an upload or a delete, files can still stay. This was so before.
- Deleting a machine while another device merges a second machine into it had the same fault. #683 fixes that one, so it isn't repeated here.

## Android and iOS

Nothing to do: the apps use the same server.

Platforms: both (server only)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzb9pEeMXiruaH5hW1y

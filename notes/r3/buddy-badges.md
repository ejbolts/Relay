# D8. Keep badges when a friend leaves

> **24 Dec, 15:10 UTC:** review fixes done and pushed at 6066a0f7 (first version: cb464b70). Nothing is left. Nothing visible changes on a screen, so there are no pictures.

Branch `feature/kept-buddy-badges`, worktree `/home/user/wt/buddy-badges`, stacked on C6 `origin/feature/rewards-for-years` (merge it after C6).

## The fault (finding F9 in s2, `test_buddy.py`)
Trained Together and Gym Buddies are worked out from the attendances of both members. Deleting an account deletes its attendances. At the next read, `sync_badges` then removed the friend's badges, pinned ones too, and the count towards the next tier went back to 0.

## What changed
- `keep_former_buddies` (`profile_badges.py`), called in `delete_account` before anything is deleted: every member who saved a workout with that person gets a note on **their own** account (setting `former_gym_buddies`): one list of their own workouts per friend who left. "These were all with the same person."
- `trained_together` counts such a list exactly like a living friend. The badge, its day, the pin and the count towards the next tier stay; a workout deleted later lowers the count, and the warning before the delete names the badge.
- Nothing about the person who left is stored: no id, name, date or time of theirs, only the member's own workout ids. Two friends who left stay two: 6 workouts with one and 6 with another do not make 10 with the same friend.
- Every shared workout is noted, whatever its date or whether it counts today; that is decided at each read. So a workout dated a day ahead of the server counts once its day comes.
- Accounts that lost a badge before: a session whose creator, or whoever used one of its codes, no longer exists counts as trained together. That brings back Trained Together. Gym Buddies cannot be brought back, because the data no longer says whether it was the same friend.
- No database migration. (D3 adds `0076`; a second one on the same parent would stop the server from starting once both are merged.)
- The note stays through a restored backup, like other settings the server manages.

## Looked at for the same mistake
Unfriending, blocking and disabling an account keep the attendances, so nothing is lost there. A friend deleting a workout changes nothing. No border and no other badge depends on another account.

## Checks
- Passed at 6066a0f7: test_profile_badges (with 6 new tests), test_train_together, test_account_archive, test_border_impact, test_profile_unlocks, and the finding's `test_buddy.py`. ruff clean.
- The two tests for the review's findings fail on cb464b70; the other four fail on C6 without this change.
- Not run: the web build and web tests (only `release.json` changed there).
- merge-tree: conflicts with D9 and `merge-stays-editable` (release notes), `pages-in-one-piece` (release.json) and `popups-wait-for-home` (`UnlockSpotlight.tsx`, which comes from C6, not from this change). D9 changes `SERVER_MANAGED_SETTINGS` too: keep both keys.

## For the reviewer: what to attack
- Two friends leave, one after the other, with shared workouts in common.
- I delete early shared workouts after the friend left: the count, the badge and the warning before the delete (test: 11 shared, two deleted).
- The friend leaves while my workout from the same session is still open and not saved: it still counts for Trained Together (the session shows it), but not for Gym Buddies. I accepted that.
- Any trace of the person who left, in any table.

## PR text
**Keep badges when a friend leaves**

What changed and why
- When a friend deleted their account, your Trained Together and Gym Buddies badges disappeared, even pinned ones.
- They now stay, with their dates. Your count towards the next badge stays too.
- Relay only remembers which of your own workouts were with the same friend. Nothing about the person who left is stored.
- Trained Together badges that were already lost this way come back by themselves.

How verified
- New tests: 11 workouts together, badge pinned, the friend deletes the account: same badges, dates, counts and pin, and no table holds the friend's id or username.
- Deleting your own training still takes the badge away, with the warning first.
- To try: train together with a second test account, then delete that account and open your collection.

Risks
- Gym Buddies badges lost before this update cannot be restored. The data no longer says who it was with.
- Merge after "Rewards for years" (C6).

Android and iOS: Suggestion, not tested on Android/iOS. The change is on the server, so both apps get it.

Platforms: both

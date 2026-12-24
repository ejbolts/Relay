# Review of D8: badges stay when a friend leaves (`feature/kept-buddy-badges`, cb464b70, on C6)

**Verdict: merge, at 6066a0f7, after C6 and with green CI. Must-fix 1 and should-fix 2 are in (see the end).**

At cb464b70 it was "merge after fixes (1)": The badge, its day, the pin and the count survive the friend's account, and nothing about the person stays. But
afterwards the account's own deletions no longer count for Gym Buddies.

## Must-fix
1. **After the friend left, deleting your own shared workouts no longer lowers Gym Buddies.** `keep_former_buddies` stores a fixed rank per workout
   ("this was the 10th", `backend/app/profile_badges.py`, `kept[workout_id] = max(count, ...)`), and `most_with_one_friend` / `day_with_one_friend` read
   that rank even when earlier workouts are gone. Reproduced with 11 shared workouts, deleting the 3rd, 4th and 5th:

   | After deleting | Friend still there | Friend's account gone (this branch) |
   | --- | --- | --- |
   | 3rd | 10 left, x10 kept, no warning | x10 kept, 11 of 50 |
   | 4th | **warning names Gym Buddies x10**, badge gone, 9 of 50 | no warning, badge stays, 11 of 50 |
   | 5th | 8 of 50 | badge stays, **11 of 50 with one friend, but 8 of 25 trained together** |

   Two counts on one page contradict each other, and AGENTS.md says an account that deletes the training that earned a badge still loses it, with
   the warning. The builder's test deletes only the 10th of 10, the one case that works. **Fix:** store which of the account's workouts belong together
   under a meaningless number per friend who left (first, second, ...) instead of the rank, and count the ones that still exist, as for a living
   friend. It says no more about the person than ranks 1 to 11 do. If even that is unwanted: count the different ranks that still exist.
   Add a test that deletes an early workout and checks badge, count and warning.

## Should-fix
2. **A workout dated after the server's day is lost for good.** `trained_together(db, friend)` without `eligible` reads the history to `date.today()`, so
   when the friend deletes the account while my shared workout is dated tomorrow by the server's clock (a phone further east), it isn't stored:
   10 trained, 9 kept, and the next day still 9. Reading one day further in `keep_former_buddies` fixes it. Rare.

## Optional
- The friend leaves while I am still training: that workout counts for Trained Together, not for Gym Buddies (9 stayed 9). The builder accepted it; so do I.
- Entries of workouts deleted since stay in the setting; harmless ids of the account's own workouts.

## Who keeps what (own tests, all through the API unless noted)
| What happens | Result |
| --- | --- |
| Unfriend, then block, then the friend goes private, then deletes the account | day 10 July, pin and counts the same after every step |
| Friend deletes their copy of the shared workout | mine unchanged; their own count drops to 0, as it should |
| Real invite, join, both finish, friend deletes the account | mine unchanged |
| I delete the 10th of 10 | badge goes, 9 left |
| Restore a backup from before, and one from after the friend left | badge, day and pin the same; the setting stays |
| Delete the 10th, then restore a backup that has it | stays 9. The same with a living friend (tested on this branch); a restore never brings the link to the session back |

## What stays about the person who left
One setting on **my** account, `former_gym_buddies`: ids of my own workouts, each with a number. No id, name, date or time of theirs; after the real flow
their id and name are in no table (own test over every table). `created_by` and `used_by` turn empty, as on develop. The setting is part of my own
downloaded backup; that is fine.

## Also checked
- **Speed** (sample-heavy, 400 shared workouts with invites, load 62, two runs each): award read 204-216 ms on C6, 207-220 ms here; the part for training
  together 2-3 ms against 4 ms. Deleting an account that trained with the heavy account: 263-278 ms on C6, 366-559 ms here. No concern.
- No migration, right. For friends who are still there the rule is unchanged, so nobody loses a badge through this change.
- Trained Together badges lost earlier coming back: the join only marks a code used when the person really joined, so this gives nothing to anyone who
  trained alone.
- Merges cleanly with D5 and D7. With D9 (`records-assisted-bodyweight`) three files conflict, `account_archive.py` among them: keep both keys.

Not tested: the app's screens (nothing visible changes), the native app.

## Second look at 6066a0f7
- The setting now holds one list of my own workout ids per friend who left, and the count works as for a living friend. The history is no longer read while the
  account is being deleted, so that is simpler and quicker than what I timed.
- Same tests again: deleting the 3rd of 11 leaves 10; before the 4th the warning names Gym Buddies x10, then badge gone and 9 of 50; after the 5th 8 and 8. Same
  as with a living friend. The workout dated tomorrow is kept and counts the next day (10, badge earned).
- Real flow, both restores and the pin: unchanged and right. The setting holds only ids of my own workouts.
- What it now says that it did not before: which of my workouts were with the same person who left. Not who. I think that is fine.

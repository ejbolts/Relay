**Merge #705 first** (and with it #682 and #686). This branch contains its commits. Planned as [D8 in the review's change list](https://github.com/ejbolts/Relay/blob/b64620cdad2bb9d1d747834214e8b5667c2c55b4/docs/reviews/2026-12-24-app-review/CHANGES.md#d8-a-friend-who-leaves-takes-no-reward-with-them).

## What changed and why

When a friend deleted their account, **your Trained Together and Gym Buddies badges disappeared**, even pinned ones. Both are worked out from the workouts you did together, and the friend's half was gone. This fault is in the live app.

- **They now stay, with their dates.** Your count towards the next level stays too.
- **Nothing about the person who left is kept:** no name, no id, no date. Relay only remembers which of *your own* workouts were with the same friend.
- **Trained Together badges already lost this way come back by themselves.**

## Earned badges are kept

No requirement changes, and nobody loses anything. Deleting your own training still takes a badge away, with the warning first, as before.

## How it was checked

There is nothing to see on a screen except the badges that stay, so there are no pictures.

- Tests: eleven workouts together, the badge pinned, the friend deletes the account. Same badges, dates, counts and pin afterwards, and no table holds the friend's id or username. They fail without this change.
- An independent reviewer tried unfriending, blocking, deleting the account, restoring a backup, and the speed of the badge list. They found that deleting your own old shared workouts no longer lowered Gym Buddies after the friend had left, and gave no warning. That is fixed, with a test: with eleven shared workouts, deleting the second one now warns first.

**To try it:** train together with a second test account, then delete that account and open your collection.

## Risks

- Gym Buddies badges lost *before* this update can't be restored: the data no longer says who the workouts were with.
- The note is stored with the account's settings. No change to the database structure.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ open the badges after a friend's account was deleted. The change is on the server, so both apps get it.

Platforms: both

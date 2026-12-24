# D7 The owner sees every comment on their workout (feature/own-comments-visible)

**READY for review.** Head a4978db6. **Both must-fixes of `review-own-comments.md` are in:** reactions to
comments by a member blocked with the workout's owner are no longer counted, and a private author comes with the name only (no photo link, no border), in
comments, answers and notices. Also without them when the owner is private, because the photo's address then answers 403. D5 (`feature/restore-keeps-privacy`) is merged in, only so that the two release lines don't conflict; merge D5
first, or both together. D7's own files: `backend/app/comments.py`, three test files, one reference paragraph, one release line.

**Rule:** on your own workout you see, are told about and can delete every comment; everyone else sees only those by members whose profile they can see.
A disabled member's comments, and those of a member blocked by or blocking the workout's owner, are hidden from everyone.
So nobody ever sees a comment on your workout that you don't.

| Author of the comment | Owner of the workout | Others |
| --- | --- | --- |
| Shares with friends only, not a friend | sees, is told, can delete (before: nothing) | only the author's friends |
| Former friend | same (before: vanished with the friendship) | who can see the author |
| Made their profile private | same (before: vanished) | nobody |
| Owner made their own profile private | same (before: all comments vanished) | can't open the workout |
| Block between owner and author, either way | hidden, as now | **hidden (before: still readable)** |
| Block between author and a third member | sees | the third member doesn't |
| Disabled | hidden, as now | hidden |
| Account deleted | the comment is gone | gone |
| Administrator looking | no extra rights | like any member; can't delete |

## Checks
| Check | Result |
| --- | --- |
| `test_comment_visibility.py` (new, 12 cases) | pass; 7 of the first 9 fail on develop's `comments.py`, the 3 added after the review cover its two points |
| workout_comments, sharing, conditional_sharing, read_cache, workout_reactions, friend_activity, performance_optimizations, notification_events, custom_reactions, profile_blocks | pass |
| ruff | clean |
| Running app, same comment by a member who shares with friends only | develop: author's friend counts 4 comments, the owner 3, the owner's delete answers 404. Branch: both 4, delete 204, then gone for both |
| Conflicts with every open feature branch | none new |

Not checked: the native app on a device (it reads the same answers; its Delete already follows `can_delete`). No layout changed, so 390x844 only.
Pictures in `media/own-comments/`: pair `social-notifications-{before,after}-390x844.png`; single `social-comments-after-390x844.png`.

## What a reviewer should attack
- **Two existing tests expected the old rule and were changed on purpose:** `test_privacy_block_unfriend_private_and_cross_workout` (author switches to
  friends-only) and `test_notifications_and_comments_batch_queries_and_preserve_visibility` ("Revoking access … immediately hides all their comment
  notices", author turns private). So taking comments away from the owner was a choice once. The new rule reverses it for the owner only, because
  what was written on your workout is yours to see and remove; the second test now checks that a block still hides them at once.
- Goes one step further than "blocked stays as now": comments behind a block with the owner are hidden from others too. If that is not wanted, drop the
  `blocked` test in `CommentAudience.sees` for viewers other than the owner; the owner then can't see something others read about them.
- The owner learns the name of a member with a private profile who wrote to them. The reactions list already shows such names.
- A few more small queries per read of comments (blocks with the owner, the viewer's own sharing), only when there are comments. The query-count test passes.

Seen, not touched: opening a notice for the last comment on a workout **with a photo** can leave the comment behind the tab bar, because the photo loads
after the scroll. Same on develop, which I read in `WorkoutComments.tsx` and `SocialFeed.tsx`, not measured there.

## PR text
Merge after the pull request for D5 (it contains that branch). Planned as D7 in the review's change list.

### What changed and why
A member who shares with friends only could comment on your public workout, and their friends could read it. You could not: no notice, no comment, no way
to delete it. Comments also vanished for you when a friendship ended or when you made your own profile private.

- **On your own workouts you now see every comment, get a notice for it and can delete it**, whoever wrote it.
- Everyone else still sees only comments by members whose profile they can see.
- **Comments of somebody you blocked, or who blocked you, are now hidden from everyone.** Before, others could still read them on your workout while you
  could neither see nor delete them. Reactions to comments follow the same rule. They come back if the block ends.
- The profile of a private author stays private: only their name shows beside what they wrote.

### How it was checked
- Tests for a friend, a former friend, a member who shares with friends only, a private profile, blocks both ways, a disabled and a deleted account, and an
  administrator. Two older tests expected the old rule and were changed.
- In the running app with sample accounts: before, the author's friend saw 4 comments and the workout's owner 3; now both see 4 and the owner can delete it.

**To try it:** with a second account, share with friends only, open a public workout of your first account and comment. Then open Notifications as the first.

### Risks
Low. Nothing stored changes. After the update, older comments and notices that were hidden from you can appear, in their right place by date.

### Android and iOS
_Suggestion, not tested on Android/iOS._ Nothing to do: the app shows what the server sends, and its Delete button already follows the same answer.

Platforms: both

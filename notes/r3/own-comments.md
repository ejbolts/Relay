# D7 The owner sees every comment on their workout (feature/own-comments-visible)

**PAUSED 24 Dec 12:15 UTC (usage limit).**
- Done and pushed: code, tests, reference paragraph, release bullet (after D5's "Backups"; this branch has D5 merged in for that line only).
- Checked: `test_comment_visibility.py` (new), workout_comments, sharing, conditional_sharing, read_cache, workout_reactions, friend_activity: exit 0.
  With develop's `comments.py`, 7 of the new tests fail. merge-tree: no new conflict. Running app (8380): a friends-only stranger's comment is seen by the
  owner and the author's friend, not by the administrator (5, 5, 3 comments); the owner deletes it (204) and it is gone for the friend.
- Left: look at `media/own-comments/social-{notifications,comments}-after-390x844.png` (taken, NOT looked at yet; the script
  `/tmp/relay-review/own-comments/shot.mjs <port> before` makes the "before" pair on the base), then write the PR text here and send "D7 ready".

**Rule:** on your own workout you see, are told about and can delete every comment; everyone else sees only those by members whose profile they can see.
A disabled member's comments, and those of a member blocked by or blocking the workout's owner, are hidden from everyone.

**For the PR text and the reviewer**
- Changed an existing test on purpose: `test_privacy_block_unfriend_private_and_cross_workout` expected that the owner no longer sees the comment after its
  author switched to friends-only; now the owner still does.
- Goes further than "as now": comments behind a block with the owner used to stay readable for others, whom the owner could neither see nor stop.
- Nothing stored changes. Older hidden comments and their unread notices appear in their right place after the update.
- No client change; reaches web and native app. Platforms: both.

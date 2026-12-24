# Review of D7: you see every comment on your own workouts (`feature/own-comments-visible`, contains D5)

Reviewed at 61999dca; "Fixed head" at the end says what I looked at afterwards.

**Verdict: merge at a4978db6** (second look at the end; at 61999dca it was "merge after fixes", 2 small ones, both in now). The promise holds for comments: seen, told, deletable. The two open points: both decided for the new rule.

## Open point 1: comments behind a block with the workout's owner are hidden from everybody. Right.
- Otherwise others read something under your workout that you can neither see nor delete, and the blocked author can't remove it either (every comment
  route answers 404 for them).
- **Nothing is deleted:** comments 4 -> 4, notices 6 -> 6, whoever blocks whom. After the unblock all four are back for everyone, with the owner's notices.
  Only workout reactions between the two are deleted for good, as on develop.
- **Counts agree** with the lists for the owner and two others, in the discussion and the feed; a feed kept with an old ETag is read again after the
  block and after the unblock. One contradiction: must-fix 1.

## Open point 2: a member who turns private keeps their comments on the owner's workout. Right, with the middle way below.
- The comment was written to the owner, about the owner's workout; "Your profile is private. Nobody else can see it." promises the profile, not messages
  sent before. Hidden, nobody could remove it: the owner gets 404, and the author gets 403 on their own comment while private (tested).
- The author is not stuck: blocking the owner works while private and hides everything at once (tested), as does deleting the comment before turning private.
- New notices can't happen: a private member gets 403 for commenting and for every reaction (tested). Old ones stay; that is "told about".
- **Middle way, concretely:** the owner sees the name, the text and Delete, and nothing else of the private profile: must-fix 2.
- So changing `test_notifications_and_comments_batch_queries_and_preserve_visibility` is right: keep the query limits and the block part, and
  expect the 20 comments and notices to stay with the owner while a **third** member no longer sees them.

## Must-fix
1. **Reactions don't follow the rule.** Bob reacts to Ann's comment on the owner's workout, then the owner blocks Bob. Ann still sees "1 fire" on her
   comment, but her notice about it is gone, and the owner sees no reaction. Before this change Ann kept the notice (by reading). Cause: `comment_notices`
   asks `audience.sees(...)`, `read_comments` counts by the viewer's own blocks only (`blocked_member_ids(db, user.id)`). TECHNICAL-REFERENCE says the rule
   covers reactions; it doesn't. **Fix:** leave reactions of members blocked with the owner out of the count too (rows stay), with a test.
2. **A private author's current photo link and border still go out** with the comment and the notice: after turning private I gave the account a new border,
   and the owner's answer carried it, plus a photo address that answers 404. **Fix:** in `_friend_from_user`, send only id and name when the author's
   profile is private and the viewer isn't the author. Older apps and the native app already accept empty values. The name can stay a button:
   the profile behind it answers 404, as on develop for someone in the reactions list (I did not look at that screen).

## Tested and fine
- Author private, owner private, both private: the owner sees, can react, reply (200, 201) and delete (204); others don't see it.
- Two others block each other: only those two miss each other's comments.
- A reply to a hidden comment is hidden with it, also for the one who wrote the reply, and comes back with it.
- **Older apps:** same routes, same fields as 1.4.2. **Native app:** its Delete follows `can_delete` (`mobile/src/features/social/Comments.tsx`); not run.
- **Train together:** each workout has one owner and its own discussion; no shared comments.
- **Notices already sent:** hidden ones reappear as unread after the update, in their place by date. Fine, and in the PR text.
- **one_moment (#696):** the comment reads aren't wrapped, on develop neither. The new query (blocks) can't break an answer: at worst one read is a
  moment old. When #696 is in, wrapping `comments()` is worthwhile. Optional.
- `test_comment_visibility.py` and `test_workout_comments.py` pass. Merges cleanly with D8. The changed older test in `test_workout_comments.py` is right.

## Optional
- After an unblock, other members' open windows learn of it only with the next timed read (`audience=OWN` in `unblock_member`).

## Fixed head 7dd25cc2 (D5's fixes merged in)
- `comments.py` is unchanged since 61999dca, so both must-fixes above are still open.
- The changed query test expects what I describe in open point 2: 20 notices stay when the friend turns private, a block empties them at once. It passes. It has no
  check of a third member; `test_comment_visibility.py` has that, so nothing more is needed.
- D5's part is the reviewed D5 plus its two fixes, nothing else (diff against adbca814).
- Run at 7dd25cc2, exit 0 means passed:
  - test_archive_sharing.py: exit 0
  - test_comment_visibility.py: exit 0

## Second look, a4978db6: merge
- **Must-fix 1 is in.** After the owner blocks Bob, neither the owner nor Ann sees his reaction to Ann's comment, and Ann has no notice of it: list and
  notices agree. After the unblock the reaction is back (nothing deleted), and a feed kept with an old ETag is answered 200 both times.
- **Must-fix 2 is in.** The comment and the notice of a private author carry id and name; photo address and border are empty (checked in the answers).
- **The three new test cases fail without the fix:** with `comments.py` from 7dd25cc2, exactly those three fail and the other nine pass. At a4978db6 all
  12 pass, and so do my own tests (block, unblock, private author, private owner, third member).
- Diff since 7dd25cc2 read in full: `comments.py`, its test and one paragraph of TECHNICAL-REFERENCE. `member_cards` replaces the two old helpers and
  nothing else used them. Nothing new found. Not rerun: `test_workout_comments.py` and the query-count test (both passed on earlier heads).

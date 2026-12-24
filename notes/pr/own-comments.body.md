**Merge #708 first.** This branch contains its commits. Planned as [D7 in the review's change list](https://github.com/ejbolts/Relay/blob/723028e5a2710443a3340327b0eaedca1c6095ef/docs/reviews/2026-12-24-app-review/CHANGES.md#d7-you-see-every-comment-on-your-own-workouts).

## What changed and why

A member who shares with friends only could comment on your public workout, and their friends could read it. **You could not:** no notice, no comment, no way to delete it. Comments also vanished for you when a friendship ended. This fault is in the live app.

- **On your own workouts you now see every comment, get a notice for it and can delete it**, whoever wrote it.
- Everyone else still sees only comments by members whose profile they can see.
- **Comments of somebody you blocked, or who blocked you, are now hidden from everyone.** Before, others could still read them under your workout while you could neither see nor delete them. Reactions to comments follow the same rule. They come back if the block ends.
- The profile of a private author stays private: only their name shows beside what they wrote, without a photo or a link.

## Before and after

| Before: the friend's comment is missing | After: it is there, 390 x 844 |
| --- | --- |
| <img width="250" alt="Before: notifications without the comment" src="https://raw.githubusercontent.com/ejbolts/Relay/5c4632f6b8f00a2a1725320a5324234027abe0d7/app-review-2026-12-24/own-comments/social-notifications-before-390x844.jpg"> | <img width="250" alt="After: notifications with the comment" src="https://raw.githubusercontent.com/ejbolts/Relay/5c4632f6b8f00a2a1725320a5324234027abe0d7/app-review-2026-12-24/own-comments/social-notifications-after-390x844.jpg"> |

<img width="250" alt="After: all comments on your own workout, with Delete" src="https://raw.githubusercontent.com/ejbolts/Relay/5c4632f6b8f00a2a1725320a5324234027abe0d7/app-review-2026-12-24/own-comments/social-comments-after-390x844.jpg">

The layout of these screens did not change, so there are no pictures at other sizes.

## How it was checked

- Tests for a friend, a former friend, a member who shares with friends only, a private profile, blocks both ways, a disabled and a deleted account, and an administrator.
- **Two older tests expected the old rule and were changed on purpose:** a friend who turns private no longer takes their comments away from the workout's owner. Otherwise nobody could remove such a comment.
- In the running app with sample accounts: before, the author's friend saw 4 comments and the workout's owner 3; now both see 4 and the owner can delete it.
- An independent reviewer weighed the new rule, and found that reactions didn't follow a block and that a private author's photo address was still sent. Both are fixed, with tests.

**To try it:** with a second account, share with friends only, open a public workout of your first account and comment. Then open Notifications as the first.

## Risks

Low. Nothing stored changes. After the update, older comments and notices that were hidden from you can appear, in their right place by date.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ comment as a member who shares with friends only, and open the workout as its owner. The app shows what the server sends, and its Delete button already follows the same answer.

Platforms: both

**Merge #732 first** (it needs #692). This branch contains their commits, so until then their changes show up here too. Afterwards it can be merged in any order. No server change and no migration. Planned as [D23 in the review's change list](https://github.com/ejbolts/Relay/blob/72d74125a729f39c2b350220d56f62ca46649628/docs/reviews/2026-12-24-app-review/CHANGES.md#d23-the-comment-box-on-a-shared-workout-is-not-covered).

## What changed and why

In the Social feed, a workout you **trained together** laid its exercises over the comment box. You could not see what you typed, and a tap on the box or on **Send** opened an exercise instead. The released app has this too.

- **The cause:** the partners' faces take a row of the card, so everything below moves down a row. The comments did not, and shared the exercises' row.
- **Now** the comments have their own row below the exercises, as on every other card.
- **Large text:** a commenter's long name made the comments wider than the card and pushed **Send** off the screen. That was so on every card. The name now breaks, and the box keeps to the card.

Cards of workouts you did alone look the same as before.

## Pictures

| Size | Before | After |
| --- | --- | --- |
| 360 × 780 | <img width="250" alt="Before at 360 × 780: the exercise lies over the comment being typed" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-trained-together-before-360x780.jpg"> | <img width="250" alt="After at 360 × 780: the comment box stands below the exercise" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-trained-together-after-360x780.jpg"> |
| 390 × 844 | <img width="250" alt="Before at 390 × 844: the exercise lies over the comment being typed" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-trained-together-before-390x844.jpg"> | <img width="250" alt="After at 390 × 844: the comment box stands below the exercise" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-trained-together-after-390x844.jpg"> |
| 440 × 956 | <img width="250" alt="Before at 440 × 956: the exercise lies over the comment being typed" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-trained-together-before-440x956.jpg"> | <img width="250" alt="After at 440 × 956: the comment box stands below the exercise" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-trained-together-after-440x956.jpg"> |

_A workout two sample accounts really trained together._

| Before, with a photo | After, with a photo | After, dark |
| --- | --- | --- |
| <img width="250" alt="Before: exercises lie over the comments and the text box" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-with-photo-before-390x844.jpg"> | <img width="250" alt="After: exercises, then the comments, then the text box" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-with-photo-after-390x844.jpg"> | <img width="250" alt="After in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/822153d3c0c839c422834c71fea766419bbad56b/app-review-2026-12-24/comment-box/social-feed-trained-together-dark-after-390x844.jpg"> |

_A friend's workout with a photo and five exercises, and the dark theme._

## How it was checked, and how to try it

- **On the released code first:** two accounts trained together in the running app, both logged sets and finished. On both cards the text box was covered by an exercise, and a tap on it could not get through.
- **With the fix:** on the same kind of real workout, tapping the box, typing and tapping Send works on both cards, at 360, 390 and 440 px, and at 320 and 390 px with text at 200 %.
- **Other cards:** a photo with one and with three partners, five partners, a failed photo upload, comments open and closed, and 280-letter comments with a very long name. For these the partners were written into the sample database.
- **Sizes:** 320 to 440 px in steps of 10 at normal and 200 % text, three folding sizes and 1440 px: no part of the card covers another or leaves it. Dark was checked at 320, 360, 390 and 440 px.
- **Tests:** a new test reads the two style sheets and checks that every part of the card has its own row. It fails without the fix. The feed, comment, reaction and partner tests pass, as do typecheck, eslint, prettier and the build.

**To try it:** train together with a friend, finish, open **Social** and tap the comment button on that workout.

## Risks

- Only styles change. The new column rule and the name's line breaks apply to comments everywhere, also on a friend's profile; at normal text size nothing looks different.
- A part added to the feed card later needs its row in both lists. The new test names the parts it knows.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ no change needed. The native app has its own feed layout, which places its parts one under the other.

Platforms: web

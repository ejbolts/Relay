**Can be merged on its own, in any order.** No server change and no migration. Planned as [C13 in the review's change list](https://github.com/ejbolts/Relay/blob/3afc28c2dcd4eeaec154d410a7c7c6203812acc3/docs/reviews/2026-12-24-app-review/CHANGES.md#c13-check-ins-that-notice-typing-slips-and-reached-goals).

## What changed and why
Typing 38.1 kg after 83.3 kg was saved without a word and flattened the chart. Now Relay asks first: "Is 38.1 kg right? Your check-in on Dec 21 was 83.3 kg." You choose **Change it** or **Yes, save it**. The number you typed stays, and a number you have answered for is not asked about twice.

- A double tap or a held Enter cannot answer it by accident, and a tap beside it does nothing.
- It asks on Home, in Body's weigh-in form and when you edit an old check-in, also without a connection.
- It compares with your own check-in nearest to that day. The longer ago that was, the more it may differ. Small and large people are treated alike.
- If you typed pounds as kilograms, or the other way round, it tells you what the number would be.
- A first check-in is only questioned below 15 kg or above 300 kg.

The check-in that reaches your weight goal now says "Goal reached: 81.3 kg" instead of "Check-in saved". On Home, **Undo** stays beside it. There is no confetti and no reward, and nothing about how fast it went. It is said once per goal. It is not said for a range to stay in.

It is also not said when a loss is nothing to celebrate: a weight under 60 kg (under 50 kg if your profile says female), more than 3% below the goal, or lost faster than about 1% a week. Such a check-in is just saved. Relay knows no heights, so it stays quiet when in doubt.

While you type a weight or body fat on Home, a late answer from the server no longer puts the old number back. Saving stores what you see.

With very large text, the title of a popup no longer slides under its close button. That button is shared by all popups and now stops growing at 48 pixels. At normal text size nothing changes.

| Width | Before: saved without a word | After: asks first | After: goal reached |
| --- | --- | --- | --- |
| 360 x 780 | <img width="250" alt="Before: 38.1 kg is saved after 83.3 kg and the chart drops" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-slip-before-360x780.jpg"> | <img width="250" alt="After: Relay asks whether 38.1 kg is right" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-slip-after-360x780.jpg"> | <img width="250" alt="After: the message says Goal reached, with Undo beside it" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-goal-after-360x780.jpg"> |
| 390 x 844 | <img width="250" alt="Before: 38.1 kg is saved after 83.3 kg and the chart drops" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-slip-before-390x844.jpg"> | <img width="250" alt="After: Relay asks whether 38.1 kg is right" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-slip-after-390x844.jpg"> | <img width="250" alt="After: the message says Goal reached, with Undo beside it" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-goal-after-390x844.jpg"> |
| 440 x 956 | <img width="250" alt="Before: 38.1 kg is saved after 83.3 kg and the chart drops" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-slip-before-440x956.jpg"> | <img width="250" alt="After: Relay asks whether 38.1 kg is right" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-slip-after-440x956.jpg"> | <img width="250" alt="After: the message says Goal reached, with Undo beside it" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-goal-after-440x956.jpg"> |

| Pounds typed as kilograms, dark theme | Below a healthy weight: just saved |
| --- | --- |
| <img width="250" alt="The question names the weight in kilograms if pounds were typed" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-pounds-after-dark-390x844.jpg"> | <img width="250" alt="57 kg with a goal of 62 kg shows only Body weight saved" src="https://raw.githubusercontent.com/ejbolts/Relay/d59a0f7f4cec6182e5d4e166133b5a85a60e70c1/app-review-2026-12-24/weigh-in/body-home-low-weight-after-390x844.jpg"> |

## How it was checked
- In the running app, from Home, Body and an old check-in: losing, gaining, keeping a range, kilograms, pounds, a first check-in and offline.
- The popup at 25 sizes from 320 to 1440 pixels wide: phones, folding phones, sideways and desktop. Dark mode at three phone sizes.
- With real double taps, 30 to 250 milliseconds apart, on Home and on Body: the question stays and nothing is saved.
- An independent reviewer looked twice. The first look found a goal celebrated at a too low weight and a double tap that skipped the question. Both are fixed: in the second look, 30 real double and triple taps and a held Enter never answered it, and one normal tap still does.
- The second look found one last thing: a loss of 2% a week for three weeks was still announced. It now stays quiet, with a test that failed before. The reviewer asked for no third look.
- 44 new tests. Of 41 deliberate mistakes put into the code, each is caught by a test.
- With a late server answer, the version before this change replaced a typed 83.1 with 82.1 and saved that. Now 83.1 stays and is saved.
- None of the 2,498 check-ins in the made-up accounts would have been questioned. Real accounts can differ.

**To try it:** on Home, type half your weight and save it. Choose **Change it**: your number is still there.

## Risks
- Someone who reaches a goal fairly fast, or with a scale that jumps around, may see only "Check-in saved".
- The limits are a judgement. Someone whose weight really changed a lot in a few days is asked once.
- A small slip, such as 85.3 instead of 83.3, is not noticed.
- A number typed on Home and left unsaved stays there, even if you then save another one on Body. The saved number is shown above it.
- Weights in an imported file are not questioned. The import already shows a review before it saves.

## Android and iOS
_Suggestion, not tested on Android/iOS:_ both rules and their words are in one shared file, `weighInCheck.ts`, so the native app can show the same popup later. Until then it saves without asking. Its check-in card also still puts the saved number back when an answer lands while you type. Both are recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

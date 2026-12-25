**Merge #693, #720, #733 (one number, one meaning) and #736 (next reward) first**, and what they need: #681, #682, #686, #694, #695, #705, #706, #712, #724, #727 and theirs. In number order they all come before this one. All are already merged into this branch, so nothing has to be settled by hand; until then their changes show up here too.

Part of the app review: [C4 in the review's change list](https://github.com/ejbolts/Relay/blob/4c2182e4f5fcf0eab44b71a473d1567cc61514d9/docs/reviews/2026-12-24-app-review/CHANGES.md#c4-a-finish-popup-that-says-what-you-achieved).

## What changed and why

After a workout, the pop-up showed three figures, then grew twice while you were reading: a suggestion arrived, then a list of records once the server had answered. The records read "All time Relative strength PR · 1.44× BW · at 82.7 kg BW". Without signal there was nothing but the figures.

Now the pop-up opens complete and keeps its height:

- **What got better:** up to three lifts, then "and 2 more". A record says what it beat: "97.5 kg × 12 · beat 95 kg × 12".
- **Heaviest yet** is named as news, with an arrow, and only if no set was ever heavier, also no warm-up, drop set or missed target. Only a record has a trophy.
- **Sets** are the working sets, as in the live header. Warm-ups and cardio are named below: "Plus 2 warm-ups and 1 cardio".
- **One greeting** at most, in the line over the title: "Your first workout", or "Welcome back" after two weeks.
- **One more row** at most: compare two machines, set a rep range or, when there is no lift and no tip to show, the next reward from #736. While another finished workout waits to be sent, there is no reward row, because the count would be one behind.
- **Without signal** it says the same. The server's answer never adds or moves a line of the open pop-up: it only corrects one where it stands, for example to "new best", and the row keeps the room it had. If older training isn't on the phone, the line says "best since 2 Oct" and has no trophy.
- **Figures stay whole:** "8,350 kg" and "2 h 22 min" keep one line on narrow phones.
- **Large text:** at 200 % the figures stand one under the other and the title scrolls away with the rest. Before, words broke in the middle and Share was cut off.
- A record on a lift without a line still gets the usual celebration message.
- A record is said once: also when you close the pop-up before the workout has synced, reopen the app in between, or resume the workout and finish it again.

Two things that belong here:

- The phone now compares **normalised machines** as the server does, so the PR badge in a live workout and the saved record agree.
- A training partner's **missed day** shows its date instead of a running "Live 5:02".

A lighter day, or more help on an assisted lift, gets no line: the pop-up then shows the figures, and the next reward if one is near. One exception follows the record rule, which compares strength with body weight: 55 kg × 12 at 80 kg can beat 57.5 kg × 12 at 85.7 kg. It says "best for your body weight", not that you lifted more. The pop-up never praises training without rest.

## Before and after

The same workout (six lifts, sample data) at three sizes, once the server had answered:

| Size | Before | After |
| --- | --- | --- |
| 360 × 780 | <img width="250" alt="Before at 360 × 780: records as Relative strength PR with a body weight ratio" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/before-360x780-2.jpg"> | <img width="250" alt="After at 360 × 780: three lifts with the set each record beat, and 2 more" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/after-360x780-2.jpg"> |
| 390 × 844 | <img width="250" alt="Before at 390 × 844: records as Relative strength PR with a body weight ratio" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/before-390x844-2.jpg"> | <img width="250" alt="After at 390 × 844: three lifts with the set each record beat, and 2 more" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/after-390x844-2.jpg"> |
| 440 × 956 | <img width="250" alt="Before at 440 × 956: records as Relative strength PR with a body weight ratio" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/before-440x956-2.jpg"> | <img width="250" alt="After at 440 × 956: three lifts with the set each record beat, and 2 more" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/after-440x956-2.jpg"> |

How the pop-up opens, before the server answers:

| Before | After |
| --- | --- |
| <img width="250" alt="Before at opening: three figures only" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/before-390x844-1.jpg"> | <img width="250" alt="After at opening: complete" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/after-390x844-1.jpg"> |

The narrowest phone, large text and dark:

| 320 px, 200 % text: top | 320 px, 200 % text: lifts | 320 px, dark |
| --- | --- | --- |
| <img width="250" alt="Title and figures under each other at 200 percent text" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/t200-320x568-1.jpg"> | <img width="250" alt="Lifts at 200 percent text, set and what it beat on two lines" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/t200-320x568-3.jpg"> | <img width="250" alt="The pop-up in dark at 320 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/dark-320x568-2.jpg"> |

An easy day with a reward near, and a workout with a warm-up, a run and long figures:

| 390 px, next reward | 390 px, long figures | 320 px, long figures |
| --- | --- | --- |
| <img width="250" alt="An easy day: the figures and the next reward, 44 of 50 workouts" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/reward-390x844-2.jpg"> | <img width="250" alt="2 h 23 min and 12.1 t on one line each, warm-ups and cardio named below" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/more-390x844-2.jpg"> | <img width="250" alt="The same workout at 320 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/eb62fc70fa7e7a9fa020a3317c5910b3c1d873dd/app-review-2026-12-24/finish-popup/more-320x568-1.jpg"> |

| | Before | After |
| --- | --- | --- |
| Heights the pop-up's body went through | 141, 228, 450 px (390 px on the widest) | one: 383 px |
| Requests the pop-up makes on opening | up to three | none |

## How it was checked

On the merged code (#693, #720, #733 and #736 included), with sample accounts only:

- **Tests:** the popup, finish lines, reward, record rule, recovery, Train together and past-workout tests pass (393), as do 8 backend files and the 253 workout tests of the mobile app. The phone and the server are checked against the same list of cases (`finishLineCases.json`), with machine adjustment, assisted and body-weight lifts. Typecheck and build pass.
- **In the real app**, with the server's answer held back for 2.5 s: one height from the first picture on, at 360, 390 and 440 px and at 200 % text on 320 px.
- **Without signal**, then back online: one height, and the server's four records are the ones the pop-up had named.
- **Every width from 320 to 440 px** in steps of 10: no figure or button breaks in the middle, and nothing runs over the edge, also with very long exercise names.
- **Said once:** three walks in the real app at 390 px. After "Resume workout" and finishing again, no message repeats a record. After closing the popup offline, reopening the app and going online, no message comes and the server has both records. A lighter set after a missed heavier one is not called the heaviest. Tests cover the same cases and fail without the change. An outside review found the opposite case: a warm-up with the same weight and reps, from before resuming, hid a new record. Now only sets that could be a record count as said. Six more tests, all failing without it.
- **An independent review** compared the phone's lines with the server's records for 1,125 lifts of made-up accounts: all agree. It found six things, all fixed here with tests, and recommends merging. A later check resumed 20,000 made-up workouts and found one rare repeat, when a set on a lighter machine was corrected to the numbers of an announced record. That is fixed too, with a test that fails without it.
- **First workout and next reward** were seen in the app, the reward also at 200 % text. A test finishes a second workout while the first still waits, and the reward stays away.
- **Together with #739:** both merged in a throwaway copy, built, and its tests and mine run (290 pass).

**To try it:**

1. Start a workout, log one set heavier than your best on two or three lifts, and finish it.
2. Do the same in flight mode, then switch it off. The pop-up should not move.

## Risks

- **API:** four additions. The exercise list has `machine_factors`; the read of older bests accepts `normalised=true`; each best in it has a `machine_factor`; and each exercise in it has `heaviest_weight_kg`. Older apps get the same values as before, plus these fields, which they ignore; a test checks the values.
- **On the device:** a finished workout that waits to be sent keeps which records its pop-up named, in one optional field. It is never sent. Entries without it are still read, and 1.4.x reads an entry with it.
- A workout finished just before the update shows its figures without lines, once. Its records come as the usual message.
- #739 (Home moves on offline) adds one line here, "You can share or resume it once it has synced." Both branches merge without a conflict and were tried together. When the connection returns, its line goes and the sheet gets 39 px lower.

## Android and iOS

No mobile source file changes. `mobile/PARITY.md` lists the two gaps.

_Suggestion, not tested on Android/iOS:_ the app's summary can use `finishLines.ts` as it is, since it has no browser code.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

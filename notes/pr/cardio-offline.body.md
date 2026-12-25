**Merge #726 first**, and what it needs before it (#679, #680, #698, #699, #717). This branch contains their commits, so until then their changes show up here too. Planned as [A10 in the review's change list](https://github.com/ejbolts/Relay/blob/61955aa2986daf024b76c37d77a2a4b7317a1776/docs/reviews/2026-12-24-app-review/CHANGES.md#a10-cardio-saves-without-signal).

## What changed and why

A cardio session logged without signal was lost: the form said "Failed to fetch", and closing the app threw the numbers away. If the server had saved it but the answer got lost, a second tap saved it twice.

Now the session is stored on the phone first and sent afterwards.

- **It is never saved twice.** It uses the queue that finished workouts already have, and each filled-in form has one id.
- **It counts at once** in the cardio week, its zone goal, the exercise's page and on Home.
- **Signing out asks first**, as for a waiting workout. Another account on the phone neither sees nor sends it.
- **If the server refuses it**, Home offers **Review workout** with the numbers you logged. Numbers it would refuse are marked at their field before anything is stored.
- **When something is missing**, such as the minutes, the form goes to the message. Before, it stayed out of sight above the form.

Two faults fixed along the way, for strength workouts too. A workout the server had already saved could **disappear from the phone, never from the server**: while the app opened on a slow connection, or when it was closed and opened again without signal. Somebody who sees that logs it again. Now it stays until the server's own list has it.

## Before and after

**Saving without signal**

| Before | After |
| --- | --- |
| <img width="250" alt="Before at 360 pixels: Failed to fetch, the session is not saved" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-offline-save-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels: saved on this device, the week counts it" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-offline-save-after-360x780.jpg"> |
| <img width="250" alt="Before at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-offline-save-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-offline-save-after-390x844.jpg"> |
| <img width="250" alt="Before at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-offline-save-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-offline-save-after-440x956.jpg"> |

**Tapping Add without the minutes**

| Before | After |
| --- | --- |
| <img width="250" alt="Before: nothing seems to happen" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-form-no-minutes-before-390x844.jpg"> | <img width="250" alt="After: the form goes to the message" src="https://raw.githubusercontent.com/ejbolts/Relay/111638a19f81cf911e8ff3302e2276f2f3cb0d12/app-review-2026-12-24/cardio-offline/cardio-form-no-minutes-after-390x844.jpg"> |

## Earned rewards are kept

No requirement changed. All 92 badges and borders of all 17 sample accounts, with 157 made-up sessions near the distances rewards ask for, are the same before and after: nothing goes, nothing comes unearned, no date moves. A test holds a pinned First Half Marathon (21.0975 km) through a release start and an edit.

## How it was checked

- **In the running app**, through a line that was really cut, asking the server each time. Always one session with all its numbers: closed and opened again, answer lost, tapped twice, two accounts, signing out, refused and saved again, opened on a slow connection, opened without signal after the answer, deleted and opened again.
- **An independent reviewer** found that a one-set session was no longer rounded, which would have taken a badge at the next deploy, and the disappearing workout. Both are fixed, and their tests fail without the fix. In a second round the reviewer tried a lost answer, a full phone, damaged entries, signing out and another account, found no more faults and recommends merging.
- New tests for the server, the shared rules, the queue, the form and the opening app. The related tests pass: 806 web, 398 server and 460 native. Four native tests failed in the full run on a busy machine, as they do on `develop`, and passed when their files were run again.
- **An exercise merged on another device** (from an outside review): the session's watts, METs and climb stayed on screen by keeping its whole old exercise, so the merged exercise still showed under its old name. Only those three figures are kept now, beside what the server lists. Seen in the app before and after; three tests fail without the change (another order, a removed entry, the same exercise twice, an edit elsewhere).
- The check for wrapped and cut text finds nothing new on the cardio and sessions screens at 320 to 440 pixels.

**To try it:** turn on flight mode, open **Training**, tap **Log cardio** and save. Close the app, open it again, turn flight mode off. The session is there once.

## Risks

- `App.tsx` now keeps a small encrypted note of confirmed saves on the phone. All workouts use that path. It goes on sign-out, like every other copy.
- `POST` and `PUT /api/workouts` accept one new optional field per exercise, `cardio_metrics` (watts, METs, climb). It is registered in `FIELDS_ADDED_IN`, so an older app cannot wipe the saved numbers. `POST /api/cardio` stays for the native app. No migration.
- A waiting session has no Edit or Delete until it is sent, as for a waiting workout.
- An older web release that opens a **refused** session for review drops its watts, METs and climb. Sending it is fine.
- As before this change: with a slow connection a workout you just deleted can show again until the server answers.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app still needs a connection for cardio. The rules are in a shared module (`frontend/src/cardioWorkout.ts`), so its form can use them with the queue it already has.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

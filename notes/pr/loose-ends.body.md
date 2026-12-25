**Merge #741, #742, #731, #732 and #702 first**, and what they need: #679, #680, #681, #682, #684, #686, #687, #688, #691, #692, #693, #694, #695, #696, #698, #699, #705, #706, #712, #713, #714, #716, #717, #719, #720, #724, #726, #727, #733, #734, #736, #739 and #740. In number order they all come before this one. All are already merged into this branch, so nothing has to be settled by hand; until then their changes show up here too. No migration.

Planned as [D25 in the review's change list](https://github.com/ejbolts/Relay/blob/58e29aa483c0561d6f9227fdb7b47e339fdf03bd/docs/reviews/2026-12-24-app-review/CHANGES.md#d25-loose-ends-with-everything-together).

## What changed and why

With all open pull requests in one build, small things showed where two changes meet. Each has its own small fix here:

1. **"48 / 50 workouts" above "Workouts 46".** Workouts with only cardio count towards the border, but not in the Workouts number. Where you have such workouts, the line now says "48 / 50 incl. cardio", and the reward you earned "Log 50 workouts, cardio included". The weekly review says "42 / 50 incl. cardio" too. What counts stays the same. Without such workouts nothing changes.
2. **Undo after removing an exercise** went away when you minimised the workout. It now stays over Home for the rest of its five seconds. The Undo for a deleted set stays too, for its usual two and a half.
3. **The rest timer** disappeared after "Keep this device". It now goes on.
4. **"12 reps at 0 kg"** in a record message for an empty weight now reads "12 reps", also in the record's details.
5. **"No working sets"** at Finish, while other exercises had some, now reads "Only warm-ups in 1 exercise".
6. **"Unfinished workout"** said "1 set logged", and Save then stored five. It now adds: "Save also ticks 4 sets you filled in."
7. **"Is 60 kg intended?"** came up for a weight that Relay had suggested itself, when a much lighter set followed. A suggested weight is no longer questioned. A slip such as 600 still is, also when it was left unticked in a saved workout that you edit or resume. The question now names the weight it compares with, not a "reference set" that may not be on the screen.
8. **"Discard changes?"** for a past workout now says what is lost: "Your changes to this workout will be lost."
9. **Home moved down** by about 36 pixels just after signing in, when "No previous session of this type yet" arrived. The line now has its place from the start.
10. **Keyboard focus** fell back to the top of the page after Undo, after answering a friend request and after sending a comment. It now goes to the exercise that came back (over Home, to the button that opens the workout), the list of requests or the comment field. After a tap there is no focus ring, and the phone's keyboard does not open by itself.
11. **"7 days left"** on a Christmas border you already have is gone.

Three wordings were compared for the first one. "48 / 50 workouts and cardio" reads as a sum of both, and broke over two lines up to 360 pixels. "48 / 50 with cardio" also fits. "48 / 50 incl. cardio" fits on one line from 320 pixels and says it most plainly.

## Pictures

Sample data, 390 × 844:

| | Before | After |
| --- | --- | --- |
| 1. Reward line | <img width="250" alt="Before: Profile: 48 / 50 workouts over Workouts 46" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/reward-line-profile-before-390x844.jpg"> | <img width="250" alt="After: Profile: 48 / 50 incl. cardio over Workouts 46" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/reward-line-profile-after-390x844.jpg"> |
| 2. Undo, just after minimising | <img width="250" alt="Before: Home without a message, the Undo is gone" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/undo-minimised-before-390x844.jpg"> | <img width="250" alt="After: Home with Lateral Raise removed and Undo" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/undo-minimised-after-390x844.jpg"> |
| 3. Rest timer after "Keep this device" | <img width="250" alt="Before: Live workout without the rest bar" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/rest-timer-after-keep-this-device-before-390x844.jpg"> | <img width="250" alt="After: Live workout with the rest bar at 2:48" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/rest-timer-after-keep-this-device-after-390x844.jpg"> |
| 4. Record with an empty weight | <img width="250" alt="Before: Record details: 0 kg x 12, 83.3 kg body + 0 kg" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/record-empty-weight-detail-before-390x844.jpg"> | <img width="250" alt="After: Record details: 12 reps, 83.3 kg body" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/record-empty-weight-detail-after-390x844.jpg"> |
| 5. Finish with warm-ups only in one exercise | <img width="250" alt="Before: Title No working sets" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/finish-warm-ups-only-before-390x844.jpg"> | <img width="250" alt="After: Title Only warm-ups in 1 exercise" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/finish-warm-ups-only-after-390x844.jpg"> |
| 6. Unfinished workout | <img width="250" alt="Before: 1 set logged" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/unfinished-workout-before-390x844.jpg"> | <img width="250" alt="After: 1 set logged, Save also ticks 4 sets you filled in" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/unfinished-workout-after-390x844.jpg"> |
| 7. Ticking a suggested 60 kg before a 25 kg set | <img width="250" alt="Before: Question: Is 60 kg intended?" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/suggested-weight-ticked-before-390x844.jpg"> | <img width="250" alt="After: The set is ticked, with its record message" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/suggested-weight-ticked-after-390x844.jpg"> |
| 8. Leaving a past workout with changes | <img width="250" alt="Before: Discard changes? without a sentence" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/discard-past-workout-before-390x844.jpg"> | <img width="250" alt="After: Discard changes? with Your changes to this workout will be lost" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/discard-past-workout-after-390x844.jpg"> |
| 9. Home in the first moment | <img width="250" alt="Before: Up next without the line, cards higher up" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/home-first-moment-before-390x844.jpg"> | <img width="250" alt="After: Up next with room for the line, cards in their place" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/home-first-moment-after-390x844.jpg"> |
| 11. A border you already have | <img width="250" alt="Before: Christmas 2026 with 7 days left" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/collection-christmas-unlocked-before-390x844.jpg"> | <img width="250" alt="After: Christmas 2026 without days left" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/collection-christmas-unlocked-after-390x844.jpg"> |

The narrowest and the widest size of the two that change a line of text:

| Size | Before | After |
| --- | --- | --- |
| 360 × 780, reward line | <img width="250" alt="Before: 49 / 50 workouts" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/reward-line-profile-before-360x780.jpg"> | <img width="250" alt="After: 49 / 50 incl. cardio" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/reward-line-profile-after-360x780.jpg"> |
| 360 × 780, unfinished workout | <img width="250" alt="Before: 1 set logged" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/unfinished-workout-before-360x780.jpg"> | <img width="250" alt="After: with the line about 4 sets" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/unfinished-workout-after-360x780.jpg"> |
| 440 × 956, reward line | <img width="250" alt="Before: 49 / 50 workouts" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/reward-line-profile-before-440x956.jpg"> | <img width="250" alt="After: 49 / 50 incl. cardio" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/reward-line-profile-after-440x956.jpg"> |
| 440 × 956, unfinished workout | <img width="250" alt="Before: 1 set logged" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/unfinished-workout-before-440x956.jpg"> | <img width="250" alt="After: with the line about 4 sets" src="https://raw.githubusercontent.com/ejbolts/Relay/f31bebcaa1c89e43adc528534b319a51b5c81ba1/app-review-2026-12-24/loose-ends/unfinished-workout-after-440x956.jpg"> |

Point 10 is about the keyboard and has no picture.

## How it was checked

On the merged code, with sample accounts only:

- **Tests:** the web tests closest to this change pass. One in `AppExerciseSwap.test.tsx` ("asks every time, from every type to every other") runs into its own 30 seconds on the busy machine, with and without this change. The server tests of borders, unlocks and the weekly review pass. Typecheck, lint and build pass.
- **Native app:** the typecheck passes, and 263 of 266 workout and collection tests. The other three:
  - One in `exercises.test.tsx` passes when run alone.
  - One in `swapMachine.test.tsx` fails the same way without this change. Its stand-in for the toasts lacks a function that the logger's tips ask for once the test runs slowly.
  - One in `savedWorkouts.test.tsx` (two in later runs) also fails on plain `develop` on this machine.

  All three files passed earlier the same day, so **look at Mobile checks before merging**.
- **Red without the change:** each point has a test that fails on the old code. The question about 600 kg after Edit and after Resume has its own.
- **An independent review** walked every point in the app and found that this slip passed without a question in a saved workout. That is fixed here, and seen in the app after Edit and after Resume.
- **In the real app:** every point was walked through before and after at 390 × 844, most of them also at 360 × 780 and 440 × 956. Undo over Home brings the exercise back, the rest goes on, and "Save also ticks 4 sets" really saves 1 + 4 sets.
- **At 320 px, light and dark:** "Unfinished workout" and "Only warm-ups in 1 exercise" fit.
- **Line breaks from 320 to 440 px:** "48 / 50 incl. cardio" stays on one line on the profile and in the Collection's details at six widths, and in the weekly review and the finish pop-up at 320 px. The check of the touched screens lists no other new place that comes from this change; it did not reach the finish pop-up.
- **Not measured:** the time to tick or add a set. The machine was too busy for timings that mean anything. The change adds one comparison to a tick. The extra read for the cardio line took about 13 ms of 1,100 ms, on the same busy machine, with the largest sample account.

The "before" pictures come from a build with all open pull requests, so the two buttons beside the name in the first row sit differently there. That is not part of this change.

**To try it:**

1. Start a workout, remove an exercise from its menu, pull the workout down and tap Undo over Home.
2. Tick a working set in one exercise and only a warm-up in another, then tap Finish.
3. Open your profile, with at least one day that only has cardio, and compare the reward line with "Workouts".

## Risks

- The words about cardio come from the server, so web apps that are still open and the native app show them too.
- A rest is recognised after "Keep this device" by the workout's exact start time. A rest that was already running while Relay updates has no start time stored yet, so it can still be lost once.
- A typed weight at or under what Relay suggested is not questioned either, even beside a much lighter set.
- A workout that is running while Relay updates may ask once more about a weight Relay suggested: its sets do not say yet what was suggested. Relay asks today as well.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ points 1, 4 and 11 come from shared files or the server, so the app gets them with this change, and 11 also fits its Collection. Points 5, 6 and 7 are worth taking over: the rules are ready in `workingSetCheck.ts`, `workoutFinish.ts` and `setEntryConfirmation.ts`, and `mobile/PARITY.md` lists them. The app's Undo and rest timer work differently and need no change for this.

Platforms: both (points 1, 4 and 11), web (the others; mobile gap recorded in `mobile/PARITY.md`)

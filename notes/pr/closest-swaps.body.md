**Merge #689 and #694 first.** This branch contains both, only because their release notes are this one's neighbours; the code does not need them. Made for #676, but it does not need that either. Planned as [D12 in the review's change list](https://github.com/ejbolts/Relay/blob/22e9d20b110c5baea54989a68eedef7622a4a421/docs/reviews/2026-12-24-app-review/CHANGES.md#d12-closest-swaps-first).

## What changed and why

**Swap exercise** showed how well a lift matches, but not how much else it works. A clean and jerk hits everything a Romanian deadlift hits, plus four other muscles, so both counted as "100%". What you used recently decided then, and after that the alphabet. With the 60 new exercises of #676, Clean and Jerk became the second suggestion for a Romanian Deadlift.

**Among equal matches, the simplest swap now comes first:**

1. lifts that train the same main muscle,
2. then the lift with the fewest other muscles,
3. then what you used recently, and then the name, as before.

Only the order changes. The same lifts are offered, with the same percentages. Cardio and the search in this sheet stay as they were.

The first step is mine. With "fewest other muscles" alone, a Lateral Raise offered shrugs before shoulder presses, and a leg curl offered calf raises before hip thrusts.

## Before and after

| Swap a Romanian Deadlift, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: Deadlift first, then Dumbbell Romanian Deadlift" src="https://raw.githubusercontent.com/ejbolts/Relay/d04922698bd794d8cda3e55114429dda08a02fc3/app-review-2026-12-24/closest-swaps/swap-romanian-deadlift-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: Dumbbell Romanian Deadlift first, then Deadlift and Trap Bar Deadlift" src="https://raw.githubusercontent.com/ejbolts/Relay/d04922698bd794d8cda3e55114429dda08a02fc3/app-review-2026-12-24/closest-swaps/swap-romanian-deadlift-after-390x844.jpg"> |

The first suggestions with #676's exercises, for somebody who used none of these lifts recently (worked out from a trial merge with it):

| Lift | Before | After |
| --- | --- | --- |
| Romanian Deadlift | Cable Pull-Through, **Clean and Jerk**, Deadlift | Cable Pull-Through, Dumbbell Romanian Deadlift, Kettlebell Swing |
| Barbell Bench Press | Decline Bench, **Dips**, Dumbbell Bench | Decline Bench, Dumbbell Bench, Incline Bench |
| Overhead Press | Arnold Press, **Barbell Thruster**, Dumbbell Shoulder Press | Arnold Press, Dumbbell Shoulder Press, Handstand Push-up |
| Lat Pulldown | **Band Row, Barbell Row**, Chest-Supported Row | Chin-up, Machine Lat Pulldown, Pull-up |
| Triceps Pushdown | **Bench Dip, Close-Grip Bench, Dips** | Dumbbell Triceps Extension, Triceps Kickback, Skullcrusher |
| Cable Fly | **Barbell Bench, Decline Bench, Dips** | Dumbbell Fly, Barbell Bench, Decline Bench |
| Lateral Raise | **Barbell Upright Row**, Cable, Machine | Cable, Machine, Barbell Upright Row |
| Leg Extension | Back Squat, **Barbell Thruster**, Bodyweight Squat | Wall Sit, Front Squat, Back Squat |
| Seated Leg Curl, 4th to 6th | Cable Pull-Through, **Clean and Jerk**, Deadlift | Cable Pull-Through, Dumbbell Romanian Deadlift, Good Morning |
| Back Squat, Barbell Row, Hip Thrust | | The first six are unchanged |

Today's library, without #676, gets better in the same way: a Romanian Deadlift now starts with its dumbbell version, a bench press with Dumbbell Bench instead of Dips, a pulldown with pull-ups instead of rows.

**Two you may see differently:**

- With #676, a Romanian Deadlift offers the ordinary **Deadlift** in 8th place instead of 3rd, behind Power Clean, Snatch and Clean and Jerk. The cause is in #676: those three have no credit for forearms and upper back there, though the Deadlift has both, so they look simpler. With those credits added, the Deadlift comes 5th and Clean and Jerk 10th. That would change weekly muscle sets, so it is a decision for #676 (`backend/app/training_metrics.py`).
- Wall Sit comes first for Leg Extension. It is the only other lift for the front of the thigh alone, but it is a hold, not a lift with sets of reps.

## How it was checked

- The finished code against the old, for every lift: 93 today and 153 with #676. Each list offers the same lifts and percentages; 78 and 144 of them have a new order.
- Clean and Jerk goes from 2nd to 7th for a Romanian Deadlift and from 5th to 12th for a leg curl, as the review had worked out.
- Two new tests, which failed before the change.
- An independent reviewer worked out every list again: same lifts and percentages, every row of the table right. With 500 exercises the list takes 0.9 ms instead of 0.6.
- In the running app at 360, 390 and 440 pixels, light and dark: the new order, the equipment filter and choosing the first one. No sideways scroll from 320 to 440 pixels.
- A trial merge with #676: no conflict, and the lists above come from it.
- The related web and mobile tests, both typechecks, eslint, Prettier and the build. "Changing the type asks every time" ran past its time limit on the busy machine, on web and mobile. Both passed with a longer limit. One mobile test (`swapMachine`, a missing toast mock) fails on `develop` too.

**To try it:** in a workout, open ⋮ beside Romanian Deadlift, then **Swap exercise**. Dumbbell Romanian Deadlift comes first.

## Risks

- A lift you used recently no longer comes first if a simpler one matches equally well. Somebody who always takes Barbell Row for a Lat Pulldown finds it 10th instead of 1st (12th with #676). Among equally simple lifts, the recent one is still first.
- The order follows the muscles set for each lift. A custom exercise with only one muscle set can move up.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rule is in `exerciseSwap.ts`, which the native app imports, so its Swap sheet gets the same order with its next build. To check: swap a Romanian Deadlift there.

Platforms: both (shared rule)

**Merge #694, #712, #724 and #727 first**, and what these need before them (#679, #680, #684, #695, #698, #699, #717, #726). They are already merged into this branch, so nothing has to be settled by hand; until then their changes show up here too. Planned as C8 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

The same training could show different numbers: 17 sets on Home and 12 on Social, 3 sets in the logger and 2 once you finished, 5 workouts in a block and 3 on Training. Now each word means one thing everywhere.

- **"Workouts"** are workouts with strength work. **"Cardio"** is one session per cardio exercise, also when it was part of a workout. Home, Training, the weekly review, blocks and friends' profiles all count this way.
- **"Sets" are working sets.** The logger, its finish question, the question about an unfinished workout, Home's friends card and Train together no longer add in warm-ups or cardio. The finish question names them on their own line.
- **Zone 2 minutes are the same on Home, Training and in the weekly review.** Without heart-rate zones, and with none picked by hand, they say "–" instead of 0. "Set zones" is right below.
- **A finished block shows the days its totals cover,** and its planned end as "planned to 20 Dec".
- **When the exercise list only shows one block, it says so:** "Not in this block", and a "This block" button that brings back all time.
- **A run finished offline** counts everywhere at once. **A deleted workout** leaves the totals at the top and its week at once; the cardio card follows when Undo has gone.

## Before and after

Both sides have the other pull requests above.

<details><summary>The same at 360 and 440 pixels</summary>

</details>

## Pictures

24 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/one-number`, which shows them with this text.

## How it was checked

- I compared the numbers on every screen for the same account: Home, Training's heading and its weeks, the weekly review, a block and a friend's view. The account has a run inside a workout, two cardio exercises in one workout and cardio on its own.
- I did it again after adding a run to a workout, while a deleted workout waited for Undo, after Undo and after the delete. Also in pounds, and with a phone in Auckland and in Los Angeles while the week changed. One number differed there, see Risks.
- An independent reviewer looked at it twice and recommends merging. The first time they found that cardio inside a workout was counted in one place and not in another, that blocks still counted differently, and that the title "Training" broke with larger text. All fixed, as is what they found the second time: the partner's card in Train together still counted warm-ups.
- Every text on the changed screens at 320, 360, 390 and 440 px, with normal and larger text. Three lines that left a word or a unit alone are fixed. The titles of Training, Exercises, Social and Body stay on one line from 320 to 440 px and up to 200 % text. Home's breaks with larger text until #692 is merged.
- The reviewer compared borders, badges, challenges, records and streaks before and after on five accounts, on the final version: all the same.
- After merging the four pull requests in, I compared the numbers again: the same result. Related web, server and native tests, typecheck, lint and build.

**To try it:** tick a warm-up and two sets, leave the rest, and tap Finish. The header, the question and the summary all say 2.

## Risks

- Some numbers get smaller, because warm-ups or cardio were counted before. No saved data changes, and no border or badge can be lost.
- Cardio saved by old versions without a workout now counts in its week on Home and Training. A week with nothing else still has no row on Training.
- The cardio card on Training uses the server's week. Around the change of the week, a phone in a time zone behind the server can show the new week's 0 sessions there while Home still counts the old week. As before; #716 changes the server to the member's own day.

## Android and iOS

The app gets the shared rules with its next build: working sets on the friends card, cardio in a week's row, and a block's workouts, dates and planned end. The logger's count, the heading, the block list and Train together still count the old way there and are listed in `mobile/PARITY.md`. Not tested on a phone.

Platforms: both for the shared rules; web for the rest (mobile gap recorded in mobile/PARITY.md)

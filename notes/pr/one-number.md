**Merge #712 first.** This branch contains its commits. Planned as {{plan:C8|C8 in the review's change list}}.

## What changed and why

The same training could show different numbers: 17 sets on Home and 12 on Social, 3 sets in the logger and 2 once you finished, 5 workouts in a block and 3 on Training. Now each word means one thing everywhere.

- **"Workouts"** are workouts with strength work. **"Cardio"** is one session per cardio exercise, also when it was part of a workout. Home, Training, the weekly review, blocks and friends' profiles all count this way.
- **"Sets" are working sets.** The logger, its finish question, Home's friends card and Train together no longer add in warm-ups or cardio. The finish question names them on their own line.
- **Zone minutes say "–" until you set heart-rate zones,** because they aren't known yet. "Set zones" is right below.
- **A finished block shows the days its totals cover,** and its planned end as "planned to 20 Dec".
- **When the exercise list only shows one block, it says so:** "Not in this block", and a "This block" button that brings back all time.
- **A run finished offline, and a workout waiting for Undo after a delete,** are already in or out of the totals.

## Before and after

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/one-number/before-training.png|Before: Training says 43 workouts logged}} | {{img:/tmp/relay-review/media/one-number/after-training.png|After: 43 workouts and 18 cardio, as on Home}} |
| {{img:/tmp/relay-review/media/one-number/before-finish-question.png|Before: 3 of 20 sets ticked, warm-ups included}} | {{img:/tmp/relay-review/media/one-number/after-finish-question.png|After: 2 of 15 working sets ticked, warm-ups on their own line}} |
| {{img:/tmp/relay-review/media/one-number/before-exercises-in-block.png|Before: exercises outside the block say Not trained}} | {{img:/tmp/relay-review/media/one-number/after-exercises-in-block.png|After: Not in this block, with a This block button}} |
| {{img:/tmp/relay-review/media/one-number/before-block-summary.png|Before: the block's dates end before its totals do}} | {{img:/tmp/relay-review/media/one-number/after-block-summary.png|After: the dates the totals cover, and the planned end}} |

## How it was checked

- I compared the numbers on every screen for the same account: Home, Training's heading and its weeks, the weekly review, a block and a friend's view. The account has a run inside a workout, two cardio exercises in one workout and cardio on its own.
- I did it again after adding a run to a workout, while a deleted workout waited for Undo, after Undo and after the delete. Also in pounds, and with a phone in Auckland and in Los Angeles while the week changed. One number differed there, see Risks.
- An independent reviewer found that cardio inside a workout was counted in one place and not in another, that blocks still counted differently, and that the title "Training" broke with larger text. All fixed.
- The titles of Training, Exercises, Social and Body stay on one line from 320 to 440 px and up to 200 % text. Home's breaks with larger text until #692 is merged.
- The reviewer compared borders, badges, records and streaks on the four sample accounts: all the same. The fixes after that don't touch them.
- Related web, server and native tests, typecheck, lint and build.

**To try it:** tick a warm-up and two sets, leave the rest, and tap Finish. The header, the question and the summary all say 2.

## Risks

- Some numbers get smaller, because warm-ups or cardio were counted before. No saved data changes, and no border or badge can be lost.
- Cardio saved by old versions without a workout now counts in its week on Home and Training. A week with nothing else still has no row on Training.
- The cardio card on Training uses the server's week. Around the change of the week, a phone in a time zone behind the server can show the new week's 0 sessions there while Home still counts the old week. As before; #716 changes the server to the member's own day.

## Android and iOS

The app gets the shared rules with its next build: working sets on the friends card, cardio in a week's row, and a block's workouts, dates and planned end. The logger's count, the heading, the block list and Train together still count the old way there and are listed in `mobile/PARITY.md`. Not tested on a phone.

Platforms: both for the shared rules; web for the rest (mobile gap recorded in mobile/PARITY.md)

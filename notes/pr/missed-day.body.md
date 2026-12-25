Can be merged on its own, in any order. Planned as [A12 in the review's change list](https://github.com/ejbolts/Relay/blob/5ee22cd65fefdac72b94ec8b27d78df86a720d4d/docs/reviews/2026-12-24-app-review/CHANGES.md#a12-a-missed-day-opens-with-its-plan).

## What changed and why

Logging Monday's workout on Thursday opened an empty workout with a running clock. It was then saved on Monday as a one-minute workout, at the time you typed it in.

Now tapping a missed day shows that day's exercises, with **Log workout** and **Empty**. This works for both kinds of split, from Home and from Training.

- **No invented time:** a workout started after its day has no clock, no rest countdown and no **Pause workout**. The header offers **Add time** instead. Without a time, it is saved without one.
- **Real time still counts:** a time you type counts, and so do minutes of logged cardio. Until six in the morning, the clock still counts for the evening before.
- **The right day:** splits with two days of the same type open the right one. For that, the server now says which day of the split was missed. This is a new, optional field.
- **Unfinished workout:** the question names the day the workout is for.

## Before and after

| A missed day tapped, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: a question whether to start a workout for 21 December" src="https://raw.githubusercontent.com/ejbolts/Relay/7b5213d4a8bf27a83a8fb90aba31aa8f7d3bb99d/app-review-2026-12-24/missed-day/home-missed-day-tapped-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the five exercises of Monday 21 December, with Log workout and Empty" src="https://raw.githubusercontent.com/ejbolts/Relay/7b5213d4a8bf27a83a8fb90aba31aa8f7d3bb99d/app-review-2026-12-24/missed-day/home-missed-day-tapped-after-390x844.jpg"> |

| The workout opened, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: an empty workout with a running clock" src="https://raw.githubusercontent.com/ejbolts/Relay/7b5213d4a8bf27a83a8fb90aba31aa8f7d3bb99d/app-review-2026-12-24/missed-day/logger-missed-day-opened-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the exercises filled in, and Add time instead of a clock" src="https://raw.githubusercontent.com/ejbolts/Relay/7b5213d4a8bf27a83a8fb90aba31aa8f7d3bb99d/app-review-2026-12-24/missed-day/logger-missed-day-opened-after-390x844.jpg"> |

| Finished, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: the finish popup says 1 min" src="https://raw.githubusercontent.com/ejbolts/Relay/7b5213d4a8bf27a83a8fb90aba31aa8f7d3bb99d/app-review-2026-12-24/missed-day/finish-popup-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the finish popup shows no time" src="https://raw.githubusercontent.com/ejbolts/Relay/7b5213d4a8bf27a83a8fb90aba31aa8f7d3bb99d/app-review-2026-12-24/missed-day/finish-popup-after-390x844.jpg"> |

## How it was checked

- In the running app with the sample accounts: both kinds of split, from Home, its calendar and Training, offline, just after midnight, on a day that already had a workout, and while another workout was open.
- After each one, nothing counted for today. This week's figures changed only for days in this week, and records got the day of the workout.
- **Friends and streaks:** the feed lists the workout under its own day, after newer ones and without a time. Weekly streaks count it in that day's week. As before, borders count two late entries a week.
- With the 1.4.2 server, and with the app from before this change sending what this one left on the phone.
- An independent reviewer compared 87,508 missed days in 3,923 random splits with today's rules: the same days and types, each with a split day of that type. The faults found, a rest countdown and **Pause workout** in a workout without a clock, are fixed.
- 26 screen sizes from 320 to 1440 pixels wide, light and dark.
- **Speed while logging:** six ticked sets cost the same drawing work as before: 64 style passes on both sides.
- New tests for the rules, the sheet, the queue and the whole path. The related web, app and server tests were run; two web tests time out on a busy machine, with and without this change.

**To try it:** on Home, tap a faded day of this week. Choose **Log workout**, tick a set and finish. No rest counts down, the popup shows no time, and the workout is on that day.

## Risks

- Changing a workout's date to an earlier day drops the minutes the clock had counted. Changing it back brings them back, and a typed time is kept.
- An older app still opens the empty workout and saves a minute, until it is updated.
- If you go back to an older app while a workout still waits to be sent, that app sends it as one minute. It does not lose it.
- Workouts already saved as one minute stay as they are.
- Dawn Patrol and Night Shift go by the start time. From now on, a workout logged for another day counts for them once you give it a time; before, the time of typing counted. Nothing stored changes, so nobody loses one.
- In Train together (read in the code, not run), your partner still sees "Live" and a running time while you log a missed day, as before.
- Replacing an open workout can ask "Workout sync conflict" first. It did so before this change too.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rules and words are in shared files (`plannedDay.ts`, `workoutResume.ts`, `workoutFinish.ts`), so the native app can show the same sheet later. It already saves no made-up time, but still shows a running clock. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

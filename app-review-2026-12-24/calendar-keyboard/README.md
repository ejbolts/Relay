# Let the keyboard move through the training calendar

Pictures for [#747](https://github.com/ejbolts/Relay/pull/747), with its full text.

**Merge #733 first**, and what it needs before it (#694, #712, #724, #727 and theirs). They are already merged into this branch, so until then their changes show up here too. #742 and #687 touch the same calendar: both merge without a conflict, and the typecheck and the closest tests pass with all of them together. Web only. Planned as [E5 in the review's change list](https://github.com/ejbolts/Relay/blob/58e29aa483c0561d6f9227fdb7b47e339fdf03bd/docs/reviews/2026-12-24-app-review/CHANGES.md#e5-the-training-calendar-works-from-a-keyboard).

## What changed and why

With a keyboard, every day of the training calendar was a stop of its own. With five years of training, it took 93 presses of the Tab key to get past the calendar on Home, and 276 on Training.

- **One stop for the whole calendar.** Tab lands on today at first, later on the day you were on last. The next Tab leaves the calendar again. The week on Home works the same way, except that the up and down arrows and Page Up and Page Down scroll the page there.
- **Keys inside it:** the arrow keys move by day and week, Home and End go to the ends of the week, Page Up and Page Down change the month. Enter or Space opens the day, as a tap does. Closing the day brings you back to it.
- **Older months load by themselves** when you reach the oldest day on screen. You stay on your day while they load.
- **Skip to content** is the first stop of the Tab key. It leads past the buttons at the top of a screen, also past the Back button, and shows only while the keyboard is on it. Pop-ups keep the keyboard inside, so it isn't there, also not in the full-screen split editor.
- **A screen reader says the whole day:** "Monday, Dec 21, 2026: Push. View 1 workout". It also says today, selected, planned and missed. A planned or missed day ends with "View plan", because that is what it opens; until now it said "Create workout" for today and for missed days.
- **Days that can't be opened** (a friend's empty days, the preview of a split) can be reached and read, but open nothing. Before, the keyboard jumped over them.

**Nothing changes for touch**, and at phone sizes the calendar looks the same as before.

## Before and after

| First press of Tab, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: the first stop is the version badge on Home" src="skip-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: a Skip to content button shows in the top left corner" src="skip-after-390x844.jpg"> |

| On today, then the up and left arrow keys, before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: the calendar slid to November and no day has the focus ring" src="calendar-before-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the focus ring is on 17 December, a week and a day before today" src="calendar-after-390x844.jpg"> |

<details><summary>The calendar at 360 and 440 pixels, in dark and on a computer</summary>

| | Before | After |
| --- | --- | --- |
| 360 | <img width="250" alt="Before at 360 pixels" src="calendar-before-360x780.jpg"> | <img width="250" alt="After at 360 pixels" src="calendar-after-360x780.jpg"> |
| 440 | <img width="250" alt="Before at 440 pixels" src="calendar-before-440x956.jpg"> | <img width="250" alt="After at 440 pixels" src="calendar-after-440x956.jpg"> |
| 390, dark | <img width="250" alt="Before in dark" src="calendar-before-390x844-dark.jpg"> | <img width="250" alt="After in dark" src="calendar-after-390x844-dark.jpg"> |
| Computer | <img width="250" alt="Before at 1440 pixels" src="calendar-before-1440x900.jpg"> | <img width="250" alt="After at 1440 pixels" src="calendar-after-1440x900.jpg"> |

</details>

## How it was checked

In the running app, with the sample accounts and real key presses:

| Case | Result |
| --- | --- |
| Tab presses to get past the calendar, five years of training | Training: 276 before, 1 now. Home with the calendar open: 93 before, 1 now. The week on Home: 7 before, 1 now |
| Page Up from December 2026 to the first month, October 2021 | The older months load on the way, 62 in 13 seconds. Tab still leaves the calendar while they load |
| A day opened with Enter, then the browser's Back button | The day closes and the focus is on it again, the same as before this change |
| Skip to content, then the browser's Back button | Goes to the screen before. The button adds no step of its own |
| Skip to content on Home (also while editing it), Sessions, Exercises, an exercise's page, Cardio trend, Log cardio, editing a saved workout, a running workout, your splits, Social, a friend's profile, Body, your profile, Settings and one of its groups, Videos and the admin console | The next Tab is the first control of the content |
| On Home's week: Page Down, then left, right, Home or End | The page comes back to the day the keyboard is on |
| Tab inside a running workout or an open day | Never reaches Skip to content or the screen behind the workout |

- **Tests:** 28 new ones for the keys, the spoken names and the button. Without the change, 17 of the new and changed calendar tests fail. 397 related tests, the typecheck, eslint and the build pass; one test ran into its time limit on a busy machine and passed when repeated.
- **Same look:** 63 pairs of pictures before and after, at 360, 390 and 440 pixels, light and dark. 56 are identical. In the others, a few pixels in the header and the profile photos differ by a shade too small to see, or the month's name sits one pixel lower. That also happens now and then without this change.
- **Not slower:** with a processor slowed down four times, opening Training takes 4.9 seconds of work, before and now. A key press draws only the month it leaves and the one it enters.
- **Text wrapping** from 320 to 440 pixels: nothing new.

**To try it:** open Relay on a computer and press Tab once, then Enter. On Training, press Tab until a day has a ring, and use the arrow keys.

## Risks

- **Plain buttons, not a "grid" for screen readers.** A correct grid needs an extra element around every day and week, thousands in a long history. The full date in each day's name gives the same information. In a screen reader's reading mode on a computer, the arrow keys read on as usual; they move over the days in its focus mode.
- **At the oldest month on screen**, Page Up stays on the day while older months load. Press it again after that.
- Not tried with a real screen reader, nor in Firefox or Safari.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rules for the keys and the spoken names are in shared files (`calendarKeys.ts` and `calendarDayName.ts`). The native app doesn't use them yet. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

**Merge #733 first**, and what it needs before it (#694, #712, #724, #727 and theirs). They are already merged into this branch, so until then their changes show up here too. #742 and #687 touch the same calendar: #742 merges without a conflict and the closest tests pass with both. Web only. Planned as {{plan:E5|E5 in the review's change list}}.

## What changed and why

With a keyboard, every day of the training calendar was a stop of its own. With five years of training, it took 93 presses of the Tab key to get past the calendar on Home, and 276 on Training.

- **One stop for the whole calendar.** Tab lands on the selected day, or on today. The next Tab leaves the calendar again. The week on Home works the same way.
- **Keys inside it:** the arrow keys move by day and week, Home and End go to the ends of the week, Page Up and Page Down change the month. Enter or Space opens the day, as a tap does. Closing the day brings you back to it.
- **Older months load by themselves** when you reach the oldest day on screen. You stay on your day while they load.
- **Skip to content** is the first stop on every screen. It leads past the buttons at the top and shows only while the keyboard is on it.
- **A screen reader says the whole day:** "Monday, Dec 21, 2026: Push. View 1 workout". It also says today, selected and planned.
- **Days that can't be opened** (a friend's empty days, the preview of a split) can be reached and read, but open nothing. Before, the keyboard jumped over them.

**Nothing changes for touch**, and at phone sizes the calendar looks the same as before.

## Before and after

| First press of Tab, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/calendar-keyboard/skip-before-390x844.png|Before at 390 pixels: the first stop is the version badge on Home}} | {{img:/tmp/relay-review/media/calendar-keyboard/skip-after-390x844.png|After at 390 pixels: a Skip to content button shows in the top left corner}} |

| On today, then the up and left arrow keys, before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/calendar-keyboard/calendar-before-390x844.png|Before at 390 pixels: the calendar slid to November and no day has the focus ring}} | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-after-390x844.png|After at 390 pixels: the focus ring is on 17 December, a week and a day before today}} |

<details><summary>The calendar at 360 and 440 pixels, in dark and on a computer</summary>

| | Before | After |
| --- | --- | --- |
| 360 | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-before-360x780.png|Before at 360 pixels}} | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-after-360x780.png|After at 360 pixels}} |
| 440 | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-before-440x956.png|Before at 440 pixels}} | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-after-440x956.png|After at 440 pixels}} |
| 390, dark | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-before-390x844-dark.png|Before in dark}} | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-after-390x844-dark.png|After in dark}} |
| Computer | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-before-1440x900.png|Before at 1440 pixels}} | {{img:/tmp/relay-review/media/calendar-keyboard/calendar-after-1440x900.png|After at 1440 pixels}} |

</details>

## How it was checked

In the running app, with the sample accounts and real key presses:

| Case | Result |
| --- | --- |
| Tab presses to get past the calendar, five years of training | Training: 276 before, 1 now. Home with the calendar open: 93 before, 1 now. The week on Home: 7 before, 1 now |
| Moving back from December 2026 to March 2023 by key | The months load on the way, and the day with the focus stays in view |
| A day opened with Enter, then the browser's Back button | The day closes and the focus is on it again, as before this change |
| Skip to content, then the browser's Back button | Goes to the screen before, as before this change. The button adds no step of its own |
| Skip to content on Home, Training, Exercises, Social, a friend's profile, Body, your profile, Videos, Settings and a running workout | The next Tab is the first control of the content |
| Tab inside a running workout or an open day | Stays inside |

- **Tests:** 32 new ones for the keys, the spoken names and the button. Without the change, 17 of the calendar tests fail. 123 related tests, the typecheck, eslint and the build pass.
- **Same look:** 63 pairs of pictures before and after, at 360, 390 and 440 pixels, light and dark. 56 are identical. In the others, profile photos differ by a shade, or the month's name sits one pixel lower, which also happens without this change.
- **Not slower:** with a processor slowed down four times, opening Training takes 7.7 seconds of work now and 8.3 before, which is within the noise. A key press draws only the month it leaves and the one it enters.
- **Text wrapping** from 320 to 440 pixels: nothing new.

**To try it:** open Relay on a computer and press Tab once, then Enter. On Training, press Tab until a day has a ring, and use the arrow keys.

## Risks

- **Plain buttons, not a "grid" for screen readers.** A correct grid needs an extra element around every day and week, thousands in a long history. The full date in each day's name gives the same information. In a screen reader's reading mode on a computer, the arrow keys read on as usual; they move over the days in its focus mode.
- **At the oldest month on screen**, Page Up stays on the day while older months load. Press it again after that.
- Not tried with a real screen reader, nor in Firefox or Safari.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rules for the keys and the spoken names are in shared files (`calendarKeys.ts` and `calendarDayName.ts`). The native app doesn't use them yet. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

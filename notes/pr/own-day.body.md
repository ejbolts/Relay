**Merge #713 first.** This branch contains its commits, with the one line there that must change for this. Planned as [D1 in the review's change list](https://github.com/ejbolts/Relay/blob/2548ceb6a9a4fd0d9ace558703deb5a474ae9e3b/docs/reviews/2026-12-24-app-review/CHANGES.md#d1-the-day-is-yours-not-the-servers).

## What changed and why

Relay goes by the server's day, which is UTC. In Auckland or Brisbane that is yesterday until 10 in the morning or later, and in America it is already tomorrow in the evening.

- **This morning's training counts at once.** Before, a run logged before breakfast was missing from the weekly zone goals and from new borders until the server's day caught up.
- **"Today" is never refused.** Starting a training block on such a morning ended in "The start date cannot be in the future."
- **Two devices in two days** agree on what you have earned. A phone that is still in yesterday can't take a border or badge away, delete or edit away one without the warning, or stop a challenge you have already won.
- **A friend in another time zone** sees your live streak, not 0.

The web app sends its local date with each request. The server believes it only within one day of its own date; no place on earth is further off.

## Before and after

A phone in Auckland on 25 December, while it is still the 24th on the server. A 40-minute run was logged this morning:

| Before | After |
| --- | --- |
| <img width="250" alt="Before: this morning's run is missing from the weekly zone goal, 23 of 150 minutes" src="https://raw.githubusercontent.com/ejbolts/Relay/1db9ce9c49fcb16658109e6cf7e0b11aef8c97ef/app-review-2026-12-24/own-day/flows-cardio-trend-before-390x844.jpg"> | <img width="250" alt="After: 63 of 150 minutes" src="https://raw.githubusercontent.com/ejbolts/Relay/1db9ce9c49fcb16658109e6cf7e0b11aef8c97ef/app-review-2026-12-24/own-day/flows-cardio-trend-after-390x844.jpg"> |
| <img width="250" alt="Before: a training block that starts today is refused" src="https://raw.githubusercontent.com/ejbolts/Relay/1db9ce9c49fcb16658109e6cf7e0b11aef8c97ef/app-review-2026-12-24/own-day/flows-block-today-before-390x844.jpg"> | <img width="250" alt="After: the block starts today" src="https://raw.githubusercontent.com/ejbolts/Relay/1db9ce9c49fcb16658109e6cf7e0b11aef8c97ef/app-review-2026-12-24/own-day/flows-block-today-after-390x844.jpg"> |

| The border this morning's run earned |
| --- |
| <img width="250" alt="After: the new border is celebrated at once" src="https://raw.githubusercontent.com/ejbolts/Relay/1db9ce9c49fcb16658109e6cf7e0b11aef8c97ef/app-review-2026-12-24/own-day/flows-award-this-morning-after-390x844.jpg"> |

No layout changes, so the pictures show one size.

## How it was checked

- An independent reviewer went through all 52 places that now use the member's day and found none wrong or forgotten, with devices in three different days, at New Year, and with a server clock 12 hours behind and 14 ahead.
- They found three faults, all fixed with tests that failed before: the stopped challenge, a missing warning before some deletes, and the friend's streak.
- Without the new date, and with today's, 17 sample accounts give the same answers as before.
- 42 new server tests, the related ones for borders, badges, sharing, edits, blocks and cardio, types and lint.

**To try it:** set the computer's time zone to Auckland in the morning (or any place that is already in the next day), log a workout for today and open Home.

## Risks

- **A phone with a wrong clock** that is one day off is believed. Training it logs is still counted once, on the day it says.
- **While travelling back across the date line,** training dated "tomorrow" waits for its day in weekly numbers. Awards, blocks and challenges stay.
- **Older apps** send no date and get the server's day, as before. So does the native app until it sends it.
- A friend who is a day behind both you and the server can still show a streak of 0 until they train, as before.
- Each request takes about 0.003 milliseconds more. Opening a large collection on the device that is a day behind takes about 0.5 seconds longer while such an award exists.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the app could send its local date in the same way (`X-Relay-Day`). Then check a workout logged just after midnight.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

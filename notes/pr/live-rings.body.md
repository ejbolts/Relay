Can be merged on its own, in any order. Planned as [B4 in the review's change list](https://github.com/ejbolts/Relay/blob/15a39e7ce6d9038814a79e3f65c028e8013dd072/docs/reviews/2026-12-24-app-review/CHANGES.md#b4-rings-and-dots-that-stop-working-when-nobody-looks).

## What changed and why

Today's ring, the live dots and the bell after a rest were redrawn 60 times a second for as long as Relay was open, even behind an open workout where nobody sees them. That is battery spent on nothing.

They look the same as before. They now move a ready-made shape instead of being drawn again for every frame, and they wait while a workout covers them.

## Measurements

The browser's work in 5 seconds, medians, on a test machine without a graphics chip:

| | Before | After |
| --- | --- | --- |
| A workout open over Home | 1,590 ms | 90 ms |
| Home, main thread | 715 ms | 122 ms |
| Home, whole browser | about the same | about the same |

An independent reviewer measured it again with a script of their own and found the same size of gain: 1,620 to 190 ms and 867 to 181 ms in one run with the workout open. Home as a whole fell by 10 to 16 % there.

Reopening a minimised workout is not slower: 115 ms to the first picture before, 90 ms after. The first review run had suggested that it was. Its script kept both versions open side by side, so the old version was timed next to the quiet new one. Timed alone, the difference is gone.

## Before and after: meant to look the same

![Today's ring and the dot on Start, moving as before, and the workout opened and put away](https://raw.githubusercontent.com/ejbolts/Relay/79bf7b687373638f01e65aa2d79b7b781a064821/app-review-2026-12-24/live-rings/home-rings-after.gif)

| Today's ring, before | After | Rest finished, before | After |
| --- | --- | --- | --- |
| <img width="250" alt="The week with today's ring before" src="https://raw.githubusercontent.com/ejbolts/Relay/79bf7b687373638f01e65aa2d79b7b781a064821/app-review-2026-12-24/live-rings/home-week-ring-before-390x844.jpg"> | <img width="250" alt="The week with today's ring after, unchanged" src="https://raw.githubusercontent.com/ejbolts/Relay/79bf7b687373638f01e65aa2d79b7b781a064821/app-review-2026-12-24/live-rings/home-week-ring-after-390x844.jpg"> | <img width="250" alt="The bell after a rest before" src="https://raw.githubusercontent.com/ejbolts/Relay/79bf7b687373638f01e65aa2d79b7b781a064821/app-review-2026-12-24/live-rings/workout-rest-done-before-390x844.jpg"> | <img width="250" alt="The bell after a rest after, unchanged" src="https://raw.githubusercontent.com/ejbolts/Relay/79bf7b687373638f01e65aa2d79b7b781a064821/app-review-2026-12-24/live-rings/workout-rest-done-after-390x844.jpg"> |

| 360 x 780, after | 440 x 956, after |
| --- | --- |
| <img width="250" alt="The week at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/79bf7b687373638f01e65aa2d79b7b781a064821/app-review-2026-12-24/live-rings/home-week-ring-after-360x780.jpg"> | <img width="250" alt="The week at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/79bf7b687373638f01e65aa2d79b7b781a064821/app-review-2026-12-24/live-rings/home-week-ring-after-440x956.jpg"> |

## How it was checked

- Both versions were compared frame by frame from 320 to 1,440 pixels wide, in light, dark, OLED and tinted looks. Early in each pulse the new ring is a full halo where the old one shows a thin line with a gap.
- Nothing got stuck after opening, dragging, minimising, reloading, rotating, and a simulated freeze and wake. While the workout is dragged down and held, Home is in view and its rings move.
- With reduced motion the bell after a rest stands still.
- 56 related tests pass. A new test fails if an endless animation goes back to redrawing every frame or is left out of the pause rule.

**To try it:** start a workout, put it away, and watch today's ring and the dot on Start. Tick a set and let the rest run out for the bell.

## Risks

- The ring uses a CSS mask, tried in Chromium only. If a browser fails to restart a paused ring, it stands still; it never disappears.
- The gain on a real phone was not measured.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ look at the ring in Safari on an iPhone, and at how smoothly a workout scrolls. The native app's own ring already stands still, so nothing changes there.

Platforms: web

Can be merged on its own, in any order. Planned as A6 in the review's change list (`docs/reviews/2026-12-24-app-review/CHANGES.md` in #678).

## What changed and why

In light mode, error messages were red words in a nearly black box, and Retry was blue on black. Coming days in the calendar, the name of your current block and the line above a superset were hard to see. A photo that could not load was an empty grey box.

- **Errors** use the theme's own colours, say what happened in plain words, and have a whole Retry button that asks again. "Something went wrong on our side" is only for the server's own faults, with the code.
- **Retry where it was missing:** Cardio and Import history have one when loading fails. It keeps the keyboard focus if it fails again.
- **"Try again" only where it can help.** A request that is refused, not found or too large says so.
- **Easier to read** in light, dark, OLED and tinted, with all six accents: coming days, the block's name, count badges, the ringing bell, the superset line, hints in empty fields and small grey text.
- **Hints in empty fields**, such as last time's measurements, are in normal weight, so they do not look typed.
- **A workout photo that cannot load** keeps its size, says so, and tries again when tapped.

## Before and after

**An error, light mode (server switched off for the comments)**

**Coming days in the calendar, dark mode**

**A photo that cannot load**

**The line above a superset**

## Pictures

24 pictures are on the `pr-media` branch: open the folder `app-review-2026-12-24/readable`, which shows them with this text.

## How it was checked

- Contrast was measured on the rendered page in five looks with six accents. Every changed text colour is at least 4.5:1, except an option that is dimmed because it cannot be chosen.
- Twenty kinds of failure went through the old and the new code: the error's kind, status and what the app then does are equal. Only the words differ.
- An independent reviewer pressed every Retry in the running app and asked for eight corrections. All are made.
- 236 related tests, typecheck, lint and build.

**To try it:** open Social, stop the server, open a workout's comments, start the server again and press Retry. For the colours, open Training in dark mode and look at the days after today.

## Risks

- The light theme's grey and red are slightly darker everywhere.
- The sign-in screen's words for a server fault come from a shared rule, so the native app shows the new ones too.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app keeps the size of a photo that cannot load but says nothing. It could use `missingPhotoLabel` and its texts from `workoutPhotoRules.ts`, and `requestFailureText` for failed requests. Light red text could use `#b03030`, because `#c53b3b` misses 4.5:1 on tinted buttons.

Platforms: web (mobile gap recorded in mobile/PARITY.md); the sign-in words for a server fault change in both

# A6 Errors and colours you can read in both themes: builder's report

Branch `feature/readable-errors-and-colours`, worktree `/home/user/wt/readable`, head `@HEAD@`, on `origin/develop` 6b2d36a1. Pushed, no pull request opened, working tree clean. Built and checked 24 Dec 2026. Version stays 1.5.0.

## Decide or know first

1. **The muted grey is not the `#636c74` you had chosen.** On the tinted light theme that shade gives 4.46 on the page and 4.2 on a raised tile. I used `#5d666e`, the shade the native app already has for the same reason. In the tinted light theme it is mixed from `#5a636b`, because `#5d666e` gave 4.42 on today's tile during a workout.
2. **The planned outline of a coming day stays as faint as today**, 1.3 to 1.9:1, so it misses 3:1. Raising it would make a planned day look like a trained one, and amber on white is only 2.1:1 at full strength. The day's number is now 5.3:1 or better.
3. **The shared sign-in rule also changes the app's words:** "The server had a problem. Try again in a moment." becomes "Something went wrong on our side (500). Try again." No file in `mobile/src` changed.
4. **Home's "Could not load your saved layout"** keeps its old markup, because `feature/no-false-empty` rewrites those lines. The new Retry look reaches it through one style rule.

## What changed

**Colours**
- Light theme: error boxes are drawn in the theme's own red on a pale red, not as a dark box. Red and the muted grey are a little darker.
- Coming days in the calendar show in every look, on Training, Home's calendar and a friend's profile.
- The current block's name takes the page's colour, which is always the opposite of the accent behind it.
- The count badges on the bell and on Friends use the theme's red for filled shapes.
- The tab bar's ringing bell is white on the accent in light mode too.
- The superset line above a grouped exercise is dark grey in light mode (your extra request). The "Up next" label itself already had 6.5:1 and is unchanged.
- Placeholders use the muted grey everywhere: one rule, four older ones removed. The browser's own grey was down to 3.4:1.

**Errors**
- `requestErrors.ts` (new) holds the words. A server fault without a reason: "Something went wrong on our side (500). Try again." Another refusal without a reason: "Something went wrong (413). Try again." No connection, no answer in time, or a web page instead of data: "Cannot reach the server. Check your connection and try again." The kind of error stays the same, so offline handling is untouched.
- A reason the server gives itself is still shown as it is.
- Retry inside an error is a whole button on its own line, everywhere, through one rule in `buttons.css`.
- Cardio and Import history had no Retry when loading failed; they have one now. A cardio session that could not be saved shows no Retry, because its form is still there.
- Error words break evenly. The splits error no longer touches the edge of the screen.

**Photos**
- A workout photo that cannot load keeps its size and says "Photo could not load, Try again". Small tiles say "Not loaded". A tap asks for it again and opens it, so you can still remove your own broken photo.

## Colours before and after

Lowest contrast over all six accents, measured on the rendered page (`/tmp/relay-review/build-readable/scan.mjs`, `scan.py`, `tab.py`). Text needs 4.5, shapes 3.

| | Light | Light tinted | Dark | OLED | Dark tinted |
| --- | --- | --- | --- | --- | --- |
| Error words on Social | 3.5 -> 5.6 | 3.5 -> 5.2 | 5.5 | 5.5 | 5.5 |
| Retry in an error (was a link) | 2.2 -> 15.7 | 2.2 -> 14.1 | 7.9 -> 15.3 | 7.9 -> 18.2 | 7.9 -> 13.3 |
| Coming day, number | 1.7 -> 5.7 | 1.7 -> 5.4 | 1.2 -> 5.3 | 1.2 -> 9.6 | 1.2 -> 7.2 |
| Block's name on Home | 2.5 -> 5.6 | 2.5 -> 5.1 | 9.0 | 9.0 -> 9.7 | 9.0 -> 8.5 |
| Superset line | 1.6 -> 7.1 | 1.5 -> 6.2 | 8.5 | 10.1 | 7.3 |
| Badge count | 5.2 | 5.2 | 3.2 -> 5.2 | 2.7 -> 5.2 | 2.7 -> 5.2 |
| Ringing bell (shape) | 1.2 -> 4.7 | 1.3 -> 4.7 | 4.7 | 4.7 | 4.7 |
| Muted grey, weekday on Home | 4.4 -> 4.8 | 4.1 -> 4.6 | unchanged | unchanged | unchanged |
| Delete button on Body | 4.3 -> 5.3 | 4.1 -> 4.9 | 5.1 | 7.2 | 5.4 |
| Placeholder, exercise search | @PH@ |
| Missing photo, words | none -> 5.5 | none -> 5.0 | none -> 7.8 | none -> 8.9 | none -> 6.5 |

## Checks

@CHECKS@

## In the running app

Chromium with sample accounts, develop on 8322 and this branch on 8321, same day.

- **Every Retry I pressed sent the request again and the error went away:** cardio, feed, comments, body measurements, exercise progress, splits, notifications and import history, each after a 500; comments also after a lost connection.
- **Not opened in the app:** the Retry in the reactions list, the machine sheet, machine settings, follow requests, workout types, share card, block summary, exercise session sheet and Home's saved layout. They get the same look from the shared rule, and I did not change what they do. A timeout, a web page instead of data, and a 413 are covered by tests only.
- **Photos:** a missing photo (404) and a lost connection, on a friend's workout in the feed; one, two and three photos; and the 72 px tiles in history. Sizes are the same as with the photo. A tap asked for thumbnail, medium and full again. With the phone truly offline the words were the same.
- **The bell** was made to ring by a real rest running out on a sped-up clock.
- **Sizes:** the core sizes with pictures, and the error, the missing photo, the feed and the calendar at every other size in the brief, at 320 to 440 in steps of 10, and at 1440x900. No sideways scroll, no cut words, Retry always 60x36 (44 px to touch), photo tiles always at the photo's size. The error runs over two even lines below 393 px and one line from there. No console errors beyond the failures I made.
- @WRAP@

## Pictures

`/tmp/relay-review/media/readable/`, before and after, taken 24 Dec. Recommended:
1. `social-feed-comments-error-light-{before,after}-390x844.png`
2. `training-sessions-coming-days-dark-{before,after}-390x844.png`
3. `social-feed-photo-missing-light-{before,after}-390x844.png`
4. `logger-live-superset-light-{before,after}-390x844.png`
5. `home-home-block-name-light-{before,after}-390x844.png`
6. `tabs-home-rest-over-light-{before,after}-390x844.png` (only this size)

The dark error pictures show that the dark box is unchanged and only the words and button differ.

## Known gaps

- **Still under 4.5:1 and not changed, because nobody asked for them:** the "v1.5.0" in Home's Web beta badge (2.9, light), the tips counter (3.4, light), the workout type under a day in This week (3.5, light), "Current" in the block list (3.1), "Before" on the block bar (4.2, light tinted), green and gold figures on tinted cards (4.2 to 4.3), and the ticks in the calendar legend (2.96, light tinted, a shape). In the logger: "Finish", the W badge, the set preview and the fold arrow. `feature/bigger-set-rows` owns the logger's colours.
- Machine photos that cannot load still show the browser's broken picture, with their caption under it.
- Names on planned blocks with a deep colour of your own choice were not measured.
- Not tested on a real phone, in Safari or with a screen reader.
- I ran no logger timing: only colours changed there.

## What a reviewer should attack

- `plainFailure` and `plainly` in `api.ts`: does anything still depend on the browser's own words, or on the class of the error?
- `[role='alert'] > .pulse-button.small` in `buttons.css` repaints every small button directly inside an alert. Is there one that should look different?
- Cardio's two kinds of error: a failed load, then a failed save, then a load that works.
- Tapping a broken photo while offline, then coming back online.
- The light error box inside screens that are always dark, such as the unlock celebration.

## Draft pull request

**Title:** Errors and colours you can read in both themes

**What changed and why**

In light mode, error messages were red words in a nearly black box, and Retry was blue on black. Coming days in the calendar, the name of your current block and the line above a superset were hard to see. A photo that could not load was an empty grey box.

- Errors use the theme's own colours, say what happened in plain words, and have a whole Retry button that asks again. "Something went wrong on our side" is only for the server's own faults, with the code.
- Cardio and Import history now have a Retry when loading fails.
- Coming days, the block's name, count badges, the ringing bell, the superset line, placeholders and small grey text are readable in light, dark, OLED and tinted, with all six accents.
- A workout photo that cannot load keeps its size, says so, and tries again when tapped.

**How it was verified and how to try it**

Contrast was measured on the rendered page before and after, in five looks with six accents. Every changed text colour is at least 4.5:1. Errors were made by failing single requests in the running app with sample data. Related tests, typecheck, lint and the build pass; the full suites run in Checks.

To try it: open Social, stop the server, open a workout's comments, start the server again and press Retry. For the colours, open Training in dark mode and look at the days after today.

**Risks**

- The light theme's grey and red are slightly darker everywhere.
- A request that fails without a reason now has different words. Code that reads the error's kind or status is unaffected.
- The words for a server fault on the sign-in screen are shared, so the app shows the new ones too.

**Android and iOS** (Suggestion, not tested on Android/iOS)

- Use `PHOTO_TILE_FAILED`, `PHOTO_TILE_FAILED_SHORT` and `missingPhotoLabel` from `workoutPhotoRules.ts` when a tile's photo cannot load; the app keeps the size but says nothing.
- Use `requestFailureText` for "Relay could not complete this request."
- Consider `#b03030` for light red text, as `#c53b3b` misses 4.5:1 on tinted buttons.

Platforms: web (mobile gap recorded in mobile/PARITY.md); the sign-in words for a server fault change in both

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

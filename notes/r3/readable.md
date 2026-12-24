# A6 Errors and colours you can read in both themes: builder's report

Branch `feature/readable-errors-and-colours`, worktree `/home/user/wt/readable`, head `aef41afb`, on `origin/develop` 6b2d36a1. Pushed, no pull request opened, working tree clean. Built and checked 24 Dec 2026, review fixes included. Version stays 1.5.0.

## Decide or know first

1. **The muted grey is not the `#636c74` you had chosen.** On the tinted light theme that shade gives 4.46 on the page and 4.2 on a raised tile. I used `#5d666e`, the shade the native app already has for the same reason. In the tinted light theme it is mixed from `#5a636b`, because `#5d666e` gave 4.42 on today's tile during a workout.
2. **The planned outline of a coming day stays as faint as today**, 1.3 to 1.9:1, so it misses 3:1. Raising it would make a planned day look like a trained one, and amber on white is only 2.1:1 at full strength. The day's number is now 5.3:1 or better.
3. **The shared sign-in rule also changes the app's words:** "The server had a problem. Try again in a moment." becomes "Something went wrong on our side (500). Try again." No file in `mobile/src` changed.
4. **`WorkoutComments.test.tsx`, "shows inline replies...", failed on this machine this morning**, on develop too. In the last run it passed. See Checks.
5. **Home's "Could not load your saved layout"** keeps its old markup, because `feature/no-false-empty` rewrites those lines. The new Retry look reaches it through one style rule.

## After the review

| Point | Now |
| --- | --- |
| 1. Placeholders | 4.6 to 5.8:1 in every look, normal weight. A typed value is at least 12.8:1, and bold in the number fields. The logger's weight and reps fields have no placeholder, so the rule does not reach them; only "Add a note" has one |
| 2. Exercise trends error | 12 px above and below, at 320, 360 and 390. The rule is in `pulse.css`, which A7 does not touch |
| 3. `database_busy` | its own words get through `authErrorText`, checked by a test, not in the running app |
| 4. "Try again." | only for 5xx, 408 and 429; 403, 404 and 413 say what is wrong |
| 5. Machine sheet | "Something went wrong on / our side (500). Try again." at 320, 360, 375 and 390. A no-break space keeps "Try again" together in the words for a failed request, and balanced lines cover the rest |
| 6. Keyboard focus | stays on Retry in Cardio and Import history when it fails again, checked with Enter in the app at 320 and 390 (Import history also at 360); a second press while it asks sends nothing (a test for Cardio, the same code in Import history) |
| 7. Share workout | 16 px on all sides, as for splits |
| 8. Touch areas | every Retry I measured is 36 px high with 44 px to touch, so nothing changed |

Still as on develop: Retry on exercise trends, the machine sheet and the exercise session sheet loses the focus when it fails again.

## What changed

**Colours**
- Light theme: error boxes are drawn in the theme's own red on a pale red, not as a dark box. Red and the muted grey are a little darker.
- Coming days in the calendar show in every look, on Training, Home's calendar and a friend's profile.
- The current block's name takes the page's colour, which is always the opposite of the accent behind it.
- The count badges on the bell and on Friends use the theme's red for filled shapes.
- The tab bar's ringing bell is white on the accent in light mode too.
- The superset line above a grouped exercise is dark grey in light mode (your extra request). The "Up next" label itself already had 6.5:1 and is unchanged.
- Placeholders: one rule, four older ones removed. The browser's own grey was down to 3.4:1. They are now 4.6 to 5.8:1 in every look and always in normal weight, so last time's numbers in "Log body measurements" and "Log weigh-in" do not look typed. The dark looks take 52% of the ink (`--p-placeholder`), the light ones the muted grey.

**Errors**
- `requestErrors.ts` (new) holds the words. A server fault without a reason: "Something went wrong on our side (500). Try again." Refusals without a reason say what is wrong: "You do not have access to this (403).", "This could not be found (404).", "This is too large to send (413).", or "Something went wrong (400)." for the rest. Only 408 and 429 add "Try again." No connection, no answer in time, or a web page instead of data: "Cannot reach the server. Check your connection and try again." The kind of error stays the same, so offline handling is untouched.
- A reason the server gives itself is still shown as it is. The exceptions are sign-in, sign-up, the feed and comments, which use `authErrorText`: it replaces the reason of a 5xx, as on develop. "Relay is busy with another save" (`database_busy`, pull request #691) now gets through there too, also in the app's sign-in.
- Retry inside an error is a whole button on its own line, everywhere, through one rule in `buttons.css`.
- Cardio and Import history had no Retry when loading failed; they have one now. A cardio session that could not be saved shows no Retry, because its form is still there.
- Error words break evenly, also on the machine sheet, and "Try again" stays on one line. The errors for splits, exercise trends and the share card have room around them.
- Retry on Cardio and in Import history stays in place while it asks, asks once, and keeps the keyboard when it fails again.

**Photos**
- A workout photo that cannot load keeps its size and says "Photo could not load, Try again". Small tiles say "Not loaded". A tap asks for it again and opens it, so you can still remove your own broken photo.

## Colours before and after

Lowest contrast over all six accents, measured on the rendered page (`/tmp/relay-review/build-readable/scan.mjs`, `scan.py`, `tab.py`). Text needs 4.5, shapes 3. A single number means no change, except in the last four placeholder rows, which show only the new value (`ph.mjs`, `ph.py`). The later scans had a workout in progress; its tile on Home is the hardest background for the muted grey, so those "after" values are the harsher case.

| | Light | Light tinted | Dark | OLED | Dark tinted |
| --- | --- | --- | --- | --- | --- |
| Error words on Social | 3.5 -> 5.6 | 3.5 -> 5.2 | 5.5 | 5.5 | 5.5 |
| Retry in an error (was a link) | 2.2 -> 15.7 | 2.2 -> 14.1 | 7.9 -> 15.3 | 7.9 -> 18.2 | 7.9 -> 13.3 |
| Coming day, number | 1.7 -> 5.7 | 1.7 -> 5.4 | 1.2 -> 5.3 | 1.2 -> 9.6 | 1.2 -> 7.2 |
| Block's name on Home | 2.5 -> 5.6 | 2.5 -> 5.1 | 9.0 | 9.0 -> 9.7 | 9.0 -> 8.5 |
| Superset line | 1.6 -> 7.1 | 1.5 -> 6.2 | 8.5 | 10.1 | 7.3 |
| Badge count | 5.2 | 5.2 | 3.2 -> 5.2 | 2.7 -> 5.2 | 2.7 -> 5.2 |
| Ringing bell (shape) | 1.2 -> 4.7 | 1.3 -> 4.7 | 4.7 | 4.7 | 4.7 |
| Muted grey, weekday on Home | 4.4 -> 4.8 | 4.1 -> 4.6 | colour not changed (4.7) | colour not changed (8.6) | colour not changed (6.1) |
| Delete button on Body | 4.3 -> 5.3 | 4.1 -> 4.9 | 5.1 | 7.2 | 5.4 |
| Placeholder, exercise search | 4.5 -> 5.7 | 4.2 -> 5.4 | 4.0 -> 5.3 | 4.6 -> 5.7 | 3.6 -> 5.0 |
| Placeholder, last measurement and weigh-in | 5.2 | 4.7 | 5.2 | 5.6 | 5.2 |
| Placeholder, comment | 5.8 | 5.6 | 5.2 | 5.7 | 4.9 |
| Placeholder, logger note | 5.2 | 4.7 | 5.2 | 5.7 | 4.9 |
| Placeholder, cardio form and exercise picker | 5.3 | 4.9 | 5.1 | 5.7 | 4.6 |
| Missing photo, words | none -> 5.5 | none -> 5.0 | none -> 7.8 | none -> 8.9 | none -> 6.5 |

## Checks

| Check | Result |
| --- | --- |
| `npx tsc -b`, eslint and prettier on changed files | pass (`c6.log`) |
| Build | pass, on the final revision |
| Related tests, 236, after the review fixes | all pass (`c6.log`); the share card and style tests ran again after the last margin change. Vitest also reports 1 unhandled error, as on develop here |
| Mobile typecheck | pass, on the final shared modules (`mt3.log`) |
| Mobile Jest, 4 related files, 75 tests | 74 passed; the social feed test hit its time limit on the busy machine and passed when run alone. Not rerun after the review fixes; no mobile test names `database_busy`, and the app does not use the block label's colour from `blockColors.ts` |
| Merge with 28 other local `feature/*` branches | no text conflicts. The merged code was not built or tested. `feature/app-review-working-notes` was left out because it deletes the code |
| Full suites | not run, by the repo's rule; they run in Checks |
| Logger timing | not run |

- **The test that failed earlier** is `WorkoutComments.test.tsx`, "shows inline replies...". It waits for the emoji sheet and gave up in every earlier run on two cores, on this branch and on develop, and passed in the last one. develop's last Checks run is green. I think the machine was too slow for its one second wait, but I did not prove that.
- **The unhandled error** is `scrollIntoView is not a function` from the existing cardio edit test. I did not touch that code.
- **Late change:** `feature/sign-out-keeps-workout` began to conflict in `api.ts` this morning, so the plain words now wrap the whole request (`1ce51844`). After that I rebuilt and repeated these in the app: comments 500 and no connection, feed 413 and web page, Home's layout 500, and sign-in. The pictures, colour scans, wrapping check and other Retry checks are from the build before it, which differs only in `api.ts`. After the review fixes I repeated the placeholder scan, the wrapping check for Exercises, Body and Cardio, and the errors on trends, the machine sheet, the share card, Cardio and Import history.

## In the running app

Chromium with sample accounts, develop on 8322 and this branch on 8321, same day.

- **Every Retry I pressed sent the request again and the error went away:** cardio, feed, comments, body measurements, exercise progress, splits, notifications, import history and Home's saved layout, each after a 500; comments also after a lost connection, and the feed after a 413 and after a web page instead of data.
- **Not opened by me, but by the reviewer:** the Retry in the reactions list, machine settings, follow requests, workout types and block summary. A timeout is covered by tests only.
- **Sign-in:** a 500 in light and dark, and no connection in light, show the new words in a readable box.
- **Cardio with no connection** keeps showing its numbers, as the trend was already on screen, and no error appears.
- **Photos:** a missing photo (404) and a lost connection, on a friend's workout in the feed; one, two and three photos; and the 72 px tiles in history. Sizes are the same as with the photo. A tap asked for thumbnail, medium and full again. The words were the same with the browser offline and the service worker on, but my script also blocked the pictures there. Coming back online was therefore not tested.
- **The bell** was made to ring by a real rest running out on a sped-up clock.
- **Sizes:** the core sizes with pictures, and the error, the missing photo, the feed and the calendar at every other size in the brief, at 320 to 440 in steps of 10, and at 1440x900. No sideways scroll, the words fit in every photo tile, and Retry is always 60x36 with the usual 44 px to touch. The error runs over two even lines on narrow phones and one line from 393 px.
- **Wrapping check** (Home, Training, Social, Body, a friend's profile and cardio, six widths, sample-regular): 7 new and 11 at more widths against the saved baseline. On Home and Body the same 7 new and 10 wider ones appear on develop today, because the sample workout has another name and state now. The eleventh is the dialog title "Cancel your current workout?" on Training, which I did not change and only compared on Home, where develop shows it too. The state "day with two workouts" was not reached. After the review fixes, Exercises, Body and Cardio again: 0 new and 9 at more widths, all 9 also on develop.

## Pictures

`/tmp/relay-review/media/readable/`, before and after, taken 24 Dec. Recommended:
1. `social-feed-comments-error-light-{before,after}-390x844.png`
2. `training-sessions-coming-days-dark-{before,after}-390x844.png`
3. `social-feed-photo-missing-light-{before,after}-390x844.png`
4. `logger-live-superset-light-{before,after}-390x844.png`
5. `home-home-block-name-light-{before,after}-390x844.png`
6. `body-log-measurements-oled-{before,after}-390x844.png` (new)
7. `training-exercises-trends-error-light-{before,after}-390x844.png` (new)
8. `tabs-home-rest-over-light-{before,after}-390x844.png` (only this size)

The comments error "after" pictures were retaken after the review fixes. The other pictures show nothing that changed.

The dark error pictures show that the dark box is unchanged and only the words and button differ.

## Known gaps

- **Still under 4.5:1 and not changed, because nobody asked for them:** the "v1.5.0" in Home's Web beta badge (2.9, light), the tips counter (3.4, light), the workout type under a day in This week (3.5, light), "Current" in the block list (3.1), "Before" on the block bar (4.2, light tinted), green and gold figures on tinted cards (4.2 to 4.3), and the ticks in the calendar legend (2.96, light tinted, a shape). In the logger: "Finish", the W badge, the set preview and the fold arrow. `feature/bigger-set-rows` owns the logger's colours.
- "Already grouped" in the superset picker is about 1.9 to 2.1:1 in light, light tinted, dark and OLED, because an option you cannot choose is dimmed to 48%. I only gave its pill a light background in light mode. The "Date" label in the weigh-in form is 4.4 in dark tinted with blue; not changed.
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
- Cardio and Import history now have a Retry when loading fails, and it keeps the keyboard focus if it fails again.
- "Try again" is only suggested where it can help. A request that is refused, not found or too large says so.
- Hints in empty fields, such as last time's measurements, are in normal weight, so they do not look typed.
- Coming days, the block's name, count badges, the ringing bell, the superset line, hints in empty fields and small grey text are readable in light, dark, OLED and tinted, with all six accents.
- A workout photo that cannot load keeps its size, says so, and tries again when tapped.

**How it was verified and how to try it**

Contrast was measured on the rendered page before and after, in five looks with six accents. Every changed text colour is at least 4.5:1, except on an option that is dimmed because it cannot be chosen. Errors were made by failing single requests in the running app with sample data. Typecheck, lint, the build and 236 related tests pass. The full suites run in Checks.

To try it: open Social, stop the server, open a workout's comments, start the server again and press Retry. For the colours, open Training in dark mode and look at the days after today.

**Risks**

- The light theme's grey and red are slightly darker everywhere.
- A request that fails without a reason now has different words. Code that reads the error's kind or status is unaffected.
- The words for a server fault on the sign-in screen are shared, so the app shows the new ones too. When the server is busy with another save, both now show its own words.

**Android and iOS** (Suggestion, not tested on Android/iOS)

- Use `PHOTO_TILE_FAILED`, `PHOTO_TILE_FAILED_SHORT` and `missingPhotoLabel` from `workoutPhotoRules.ts` when a tile's photo cannot load; the app keeps the size but says nothing.
- Use `requestFailureText` for "Relay could not complete this request."
- Consider `#b03030` for light red text, as `#c53b3b` misses 4.5:1 on tinted buttons.

Platforms: web (mobile gap recorded in mobile/PARITY.md); the sign-in words for a server fault change in both

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

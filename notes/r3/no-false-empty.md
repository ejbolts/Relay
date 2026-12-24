# B1 The app never says you are empty before it knows: builder's report

Branch `feature/no-false-empty`, worktree `/home/user/wt/no-false-empty`, head `bddc6c9d`. Pushed, no pull request opened, working tree clean. It contains `feature/weekly-streak` (pull request 680), which must merge first, and is best merged after A6 (`feature/readable-errors-and-colours`), which makes the red error box readable. It merges without conflicts with `develop`, 680, 681, A6 (`5dc3dd92`) and the seven other open branches of this review (`back-closes-menus`, `keep-unsaved-split`, `home-text-in-one-piece`, `kinder-weekly-review`, `instant-exercise-picker`, `lighter-live-rings`, `keep-back-off-weights`).

## After the review ("merge after fixes")

| Point | What was done |
| --- | --- |
| 1. Start plans months-old sets after 10 s | Fixed. A planned start waits until the dashboard and the workouts are in, however slow, also while Try again reads them. Empty starts at once. If one of them fails, it starts from what there is, as develop does. The one difference from develop: after 10 s it no longer waits for reads it does not use (records, check-ins, exercises). The bar "Getting your latest training…" at the top was already there and stays for the whole wait, so no text was added. `late.mjs` with the workouts held 16 s: both develop and this branch open the logger after the answer, with the same current sets (82.5 kg, 2 days ago) |
| 1b. Named in the review, small | The logger says "Loading your previous entries…" or "Your previous entries could not be loaded." instead of "No previous entries for this exercise yet." while the workouts are missing |
| 2. Zone 2 card | "Loading your cardio goals…" or "Your cardio goals could not be loaded." The failure tests now switch on every Home card |
| 3. Red box | Not touched. Pictures retaken on a throw-away merge with A6 |
| 4. Training's card | Above the calendar, on screen at 390x844 without scrolling. Layout shift on a slow opening still 0 (develop 0.144) |
| 5. Body's goal button | "New goal" until the goals are known, "Set a goal" only once there are none |
| 6. Try again keeps focus | It is no longer disabled while it asks, but a second press does nothing. Checked with the keyboard: focus stays while it asks and when it fails again. Once the content arrives the card is gone, and the focus with it |
| 7. Abort signals, special case in `App.tsx` | Both gone. `api.ts`, `bodyMeasurementStore.ts` and `firstHome.ts` are as on the parent branch. **One thing did depend on the signals:** see below |

**What the signals did.** Tested with a server that takes the opening reads, never answers them, and then answers new ones. Over plain HTTP/1.1 the browser allows six connections, and the hung reads hold them: with the signals Try again recovered in 4 s, without them it had not after 20 s. Over HTTP/2 it recovers without them (9 s at a machine load near 40), also when every read hangs. With every read hanging on HTTP/1.1 neither version had recovered after 20 s. Relay is meant to be opened over HTTPS, and that Tailscale Serve uses HTTP/2 there is an assumption, not something tested here. So the gap is a phone on a plain `http://` address whose server hangs rather than fails; a reload should clear it (not tested). If that matters, the signals are one revert away (`199326e7`).

## What changed

- **One shared rule** (`frontend/src/homePendingReads.ts`): each of the five opening reads (dashboard, exercises, workouts, records, check-ins) is waiting, shown or failed. Each read marks its own failure. An answer already shown is never replaced by a failure, and this device's saved copies win over the problem card.
- **Home, Training, Exercises and Body** show one card, "Could not load your …" with **Try again**, when something they need failed. After 10 seconds without an answer it says "Still loading your …". Unknown figures are placeholders while waiting and "–" when they failed. Texts that only fit a new account ("Log your first session", "Set up split", "0 workouts logged", "Your log is empty", "No exercises yet", "0 check-ins", …) need the read behind them.
- **Start** can be reached whatever is missing. A planned workout waits for the dashboard and the workouts; an empty one starts at once.
- **"Start a block"** no longer blinks when blocks are read again (own commit).
- **Outlines** (own commit): Training and Body open behind an outline with their own title and shape, and "Cardio this week" stands in its place from the start for an account that has cardio.
- Release bullet "Loading problems" after "Offline" in `frontend/release.json` and `docs/RELEASE-NOTES.md`; a paragraph in `docs/TECHNICAL-REFERENCE.md`. Version stays 1.5.0.
- Section 12 (the phone's own copy sooner) is **not** in the branch: see Performance.

The first commit still has "WIP:" in its title, because history was not to be rewritten.

## Checks

| Check | Result |
| --- | --- |
| `npx tsc -b`, eslint and prettier on every touched file, build | pass on the final code |
| vitest, 15 related files (395 tests) on the final code | 394 pass, 1 fails: see below |
| Wrap check at 320 to 440, sample-regular, against the review's baseline | Sessions and Exercises: 0 new. Home: 3 new. Body: 0 new, 9 at more widths. The Home and Body lists are the same on develop today, so none comes from this change. Fixed: 4, all on Home |
| `git merge-tree` with develop, 680, 681, A6 and the 7 others named above | no conflicts |

**The one failure, and one stray error, are on unmodified develop too** (same two files, taking turns, load near 40). `AppExerciseSwap` "asks every time, from every type to every other" has its own 30 s limit and needs a little more on this machine; with a longer limit, in a throw-away copy only, the file passed 13 of 13 on this branch. `CardioScreen.test.tsx` passes all its tests but vitest reports "scrollIntoView is not a function", from a line this branch does not touch. Both make the run end with an error here; CI should tell whether they do there.

`AppOpeningData` passed 46 of 46 this time. It can fail under heavy load, on develop too: when a test runs longer than 5 s, the app's own 5-second check adds a second call ("called 2 times"). Shown by adding a 6 s wait to one such test on unmodified develop, which then fails the same way. At a lower load the file passed 4 of 4 times here and 3 of 3 on develop. `SharedWorkoutHistory` "puts reaction and comment buttons…" waits 1 s for a file loaded on demand; it passed 7 of 7 with a 30 s wait (not compared with develop).

## In the running app

Checked again after the review's fixes: the layout shift and Try again by keyboard on the final build; the false-empty count, the late start, and every tab with the dashboard failing and every Home card switched on one build earlier. Between the two, only the code of the cardio goal card was rearranged (`57cee99b`), same texts, covered by its tests. The rest of this section is from the build before the review.

Chromium with sample accounts, develop on one port and this branch on the other, on the same UTC day.

- **Every read failing alone, all failing, each one hanging, all hanging** (sample-regular, without saved copies): the right card on every tab and no false text in any frame. Start opened the logger every time (before the review; since then a planned start waits while the dashboard or the workouts hang, which the tests cover). No console errors. On develop the same cases show "Set up split", "Log your first session", "0 workouts logged", "Your log is empty", "No exercises yet" and "0 check-ins"; a hanging read leaves the tabs on their outline without end, and with everything hanging Start cannot be reached.
- sample-heavy, sample-edge and sample-new: a smaller set of failures, also right. sample-new really is empty and still sees the new-account texts once its reads have answered. On sample-edge, Start opens its "Unfinished workout" question, as on develop.
- **Offline**: with saved copies the normal content and no card; without them, the card on every tab. With copies, all reads failing or hanging also show the normal content.
- **Try again**: "Loading … again", "Still loading" after another 10 s, then the content.
- **A read that fails after you moved to a tab that does not use it** gives develop's toast, "Request failed (500)". Unlike develop, Training and Home then show the card.
- **A brand new account** (real sign-up): every tab is the same as on develop after loading. While loading, the check-in line shows a placeholder until the check-ins arrive, where develop says "Not logged today".
- Sizes: the problem cards on Home, Training and Body at 20 more widths (320 to 440 in steps of 10, every size in the brief, 1440x900): no sideways scroll, no console errors. Dark mode at 390x844 for every state.

## Performance

The machine was shared and overloaded, so read these as develop against this branch taking turns, not as phone times.

**The false empty flash and the time to Home's figures.** Timing lane, 4x slower processor, 9 reopenings each. Measured before the review, one commit before `f61e17c8`.

| Account | Flash, develop | Flash, branch | First real figures, develop | First real figures, branch |
| --- | --- | --- | --- | --- |
| sample-heavy | 1 of 9 | 0 of 9 | 1,886 ms (1,456-4,638) | 1,715 ms (890-2,638) |
| sample-regular | 1 of 9 | 0 of 9 | 2,260 ms (948-2,813) | 1,608 ms (862-2,409) |

The ranges overlap: the branch is not slower, and no gain is claimed. Counted again off the lane on `f61e17c8`: with a frame-by-frame search for the false sentences and no artificial slowdown at a load of 52 to 66, 9 reopenings each: develop 4 of 9 (sample-heavy) and 4 of 9 (sample-regular), branch 0 of 9 and 0 of 9. All 36 openings reached real figures. After the review's fixes, load near 45, same method: develop 1 of 9 and 3 of 9, branch 0 of 9 and 0 of 9, all 36 reached real figures.

**Layout shift on Training**, sample-regular, answers held back 1.5 s, at 390x844: develop 0.145 and 0.148, branch 0 and 0; on the final build develop 0.144, branch 0. At 440x956, before the review: 0.135 and 0.149 against 0 and 0. At 360x780 neither moved (0.001 at most). Body does not shift on either.

**Opening straight on Training or Body.** An early build was slower there than develop, because the opening ended in a low-priority step. That step is gone for every tab. The reviewer measured no slowdown on the build before it went; not measured again.

**Section 12** (the phone's own copy sooner), built separately and measured only: no gain, so it is left out. Home's figures without and with it, 9 reopenings each, off the lane at a load near 50: sample-heavy 3,137 ms (2,424-5,551) and 3,462 ms (2,162-4,714); sample-regular 3,221 ms (2,815-5,104) and 3,842 ms (2,852-4,849).

## Evidence

`/tmp/relay-review/media/no-false-empty/`, 42 PNGs: before (develop) and after for six states at 360x780, 390x844 and 440x956, and after in dark at 390x844. All "could not load" after-pictures were retaken on a throw-away local merge of this branch and A6 (`199326e7` with `5dc3dd92`, never pushed) and looked at. The "still loading" ones are from before the review. Scripts and logs: `/tmp/relay-review/no-false-empty/`.

## Known gaps

- When nothing answers at all, Training asks for `/api/cardio` twice: two parts of the screen read it before any revision is known. With saved copies and everything hanging, Body's goals (4 times) and sizes (2 times) repeat too. Not compared with develop, and not caused by Try again.
- On a plain `http://` address, Try again can stay stuck behind reads that hang (see point 7).
- Not tested on a real phone, in Safari, or with a screen reader.

## Seen on develop too, not changed

- In the light theme the red error box is drawn dark. A6 fixes it.
- With every answer held back 1.5 s, the weekly review popup can open on an account marked as having seen it today. It opened once on develop and in earlier runs on this branch. Cause not looked into.

## Mobile

No file under `mobile/` changed, and the app imports none of the changed modules, so no `PARITY.md` entry. Suggestion, not tested on Android/iOS: when the app's screens are next touched, use `homePendingReads.ts` for the same wording.

## Draft pull request

**Title:** Say what could not be loaded instead of looking empty

**Merge #680 first**; this branch contains it. Best merged after `feature/readable-errors-and-colours`, which makes the red error box readable in the light theme. Both merge without conflicts.

### What changed and why

When the server was slow or a read failed, Home, Training and Body could tell someone with years of training "Log your first session", "0 workouts logged" or "Your log is empty". On a slow device this also flashed up on ordinary openings.

- Each screen now knows which of its reads are waiting, shown or failed, and only calls an account empty once the answer says so.
- A failed read shows "Could not load your …" with **Try again**. After 10 seconds it says "Still loading your …". Saved copies are still shown first.
- Start is always reachable. A planned workout waits for the training it is planned from, under "Getting your latest training…"; an empty one starts at once.
- "Set a weekly goal", "Set a goal" and "No previous entries" also wait for their answer.
- "Start a block" no longer blinks while blocks are read again.
- Training and Body open behind an outline of their own, and Training's calendar no longer jumps when "Cardio this week" arrives.

### How it was verified and how to try it

- Slow openings that showed a false sentence, 9 each for two accounts: develop 4 of 18, this branch 0 of 18.
- With the workouts held back 16 seconds, Start opens the same current sets as on develop.
- Each read failing alone, all failing, each hanging and all hanging: the right message on every tab. When reads fail, Start works; while the dashboard or the workouts hang, Empty starts at once and a planned workout waits. Offline with and without saved copies too.
- A new account made through the sign-up form sees the same screens as before once loaded.
- Training's layout shift on a slow opening: 0.144 before, 0 after.
- Typecheck, lint, formatting and the build pass. Of 395 related tests 394 pass; the other has a fixed 30-second limit that this overloaded machine misses on `develop` too, and passes with more time.

To try it: in the browser's developer tools, block `/api/workouts/snapshot`, clear the site's IndexedDB and reload. Home and Training say the workouts could not be loaded; unblock it and press Try again.

### Pictures

Before is `develop`. The "could not load" after-pictures show this branch **merged with `feature/readable-errors-and-colours`**, which gives the error box its readable colour.

### Risks

- `App.tsx`'s refresh changed: a failure is now recorded per read.
- After 10 seconds a planned start no longer waits for reads it does not use, such as records.
- On a plain `http://` address, where browsers allow six connections, Try again can wait behind requests that hang. Over HTTP/2 it does not.
- No API or stored data changes.

### Android and iOS

Suggestion, not tested on Android/iOS: reuse the same rule and wording when those screens are next changed.

Platforms: web

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

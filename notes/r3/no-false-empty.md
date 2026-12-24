# B1 The app never says you are empty before it knows: builder's report

Branch `feature/no-false-empty`, worktree `/home/user/wt/no-false-empty`, head `f61e17c8`. Pushed, no pull request opened, working tree clean. It contains `feature/weekly-streak` (pull request 680), which must merge first. It merges without conflicts with `develop` and `feature/keep-unlocked-rewards` (681), and with the seven other open feature branches tried.

## What changed

- **One shared rule** (`frontend/src/homePendingReads.ts`): each of the five opening reads (dashboard, exercises, workouts, records, check-ins) is waiting, shown or failed. Each read marks its own failure. An answer already shown is never replaced by a failure, and this device's saved copies win over the problem card.
- **Home, Training, Exercises and Body** show one card, "Could not load your …" with **Try again**, when something they need failed. After 10 seconds without an answer it says "Still loading your …". Unknown figures are placeholders while waiting and "–" when they failed. Texts that only fit a new account ("Log your first session", "Set up split", "0 workouts logged", "Your log is empty", "No exercises yet", "0 check-ins", …) need the read behind them.
- **Start** can be reached whatever is missing. A refresh that replaces another ends the older requests, so Try again never asks twice.
- **"Start a block"** no longer blinks when blocks are read again (own commit).
- **Outlines** (own commit): Training and Body open behind an outline with their own title and shape, and "Cardio this week" stands in its place from the start for an account that has cardio.
- Release bullet "Loading problems" after "Offline" in `frontend/release.json` and `docs/RELEASE-NOTES.md`; a paragraph in `docs/TECHNICAL-REFERENCE.md`. Version stays 1.5.0.
- Section 12 (the phone's own copy sooner) is **not** in the branch: see Performance.

The first commit still has "WIP:" in its title, because history was not to be rewritten.

## Checks

| Check | Result |
| --- | --- |
| `npx tsc -b`, eslint and prettier on every touched file, build | pass (tsc on the final code) |
| vitest on the final code: AppOpeningData, AppStartup, AppLaunchPrompts, CardioScreen, homePendingReads, savedSettingsFirst | All pass. AppOpeningData failed 4 of 40 in the joint run at a load near 85, then passed 40 of 40 alone. See below |
| vitest before the merge and the last commits: 16 App files (349 tests) and the other related files | pass, but for one load failure below |
| Wrap check at 320 to 440, sample-regular, against the review's baseline | Sessions and Exercises: 0 new. Home: 3 new. Body: 0 new, 9 at more widths. The Home and Body lists are the same on develop today, so none comes from this change. Fixed: 4, all on Home |
| `git merge-tree` with develop, 680, 681 and 7 other feature branches | no conflicts |

`AppOpeningData` fails under heavy load, on develop too: when a test runs longer than 5 s, the app's own 5-second check adds a second call ("called 2 times"). Shown by adding a 6 s wait to one such test on unmodified develop, which then fails the same way. At a lower load the file passed 4 of 4 times here and 3 of 3 on develop. `SharedWorkoutHistory` "puts reaction and comment buttons…" waits 1 s for a file loaded on demand; it passed 7 of 7 with a 30 s wait (not compared with develop).

## In the running app

Chromium with sample accounts, develop on one port and this branch on the other, on the same UTC day.

- **Every read failing alone, all failing, each one hanging, all hanging** (sample-regular, without saved copies): the right card on every tab and no false text in any frame. Start opened the logger every time. No console errors. On develop the same cases show "Set up split", "Log your first session", "0 workouts logged", "Your log is empty", "No exercises yet" and "0 check-ins"; a hanging read leaves the tabs on their outline without end, and with everything hanging Start cannot be reached.
- sample-heavy, sample-edge and sample-new: a smaller set of failures, also right. sample-new really is empty and still sees the new-account texts once its reads have answered. On sample-edge, Start opens its "Unfinished workout" question, as on develop.
- **Offline**: with saved copies the normal content and no card; without them, the card on every tab. With copies, all reads failing or hanging also show the normal content.
- **Try again**: "Loading … again" with the button off, "Still loading" after another 10 s, then the content. No request left doubled.
- **A read that fails after you moved to a tab that does not use it** gives develop's toast, "Request failed (500)". Unlike develop, Training and Home then show the card.
- **A brand new account** (real sign-up): every tab is the same as on develop after loading. While loading, the check-in line shows a placeholder until the check-ins arrive, where develop says "Not logged today".
- Sizes: the problem cards on Home, Training and Body at 20 more widths (320 to 440 in steps of 10, every size in the brief, 1440x900): no sideways scroll, no console errors. Dark mode at 390x844 for every state.

## Performance

The machine was shared and overloaded, so read these as develop against this branch taking turns, not as phone times.

**The false empty flash and the time to Home's figures.** Timing lane, 4x slower processor, 9 reopenings each. Measured on the build before the last commit, which does not touch Home.

| Account | Flash, develop | Flash, branch | First real figures, develop | First real figures, branch |
| --- | --- | --- | --- | --- |
| sample-heavy | 1 of 9 | 0 of 9 | 1,886 ms (1,456-4,638) | 1,715 ms (890-2,638) |
| sample-regular | 1 of 9 | 0 of 9 | 2,260 ms (948-2,813) | 1,608 ms (862-2,409) |

The ranges overlap: the branch is not slower, and no gain is claimed. Counted again off the lane on the final build: with a frame-by-frame search for the false sentences and no artificial slowdown at a load of 52 to 66, 9 reopenings each: develop 4 of 9 (sample-heavy) and 4 of 9 (sample-regular), branch 0 of 9 and 0 of 9. All 36 openings reached real figures.

**Layout shift on Training**, sample-regular, answers held back 1.5 s, final build at 390x844: develop 0.145 and 0.148, branch 0 and 0. At 440x956, one commit earlier: 0.135 and 0.149 against 0 and 0. At 360x780 neither moved (0.001 at most). Body does not shift on either.

**Opening straight on Training or Body.** An early build of this branch was slower there than develop: from the end of the refresh to real content, a median of 2.7 s against 2.0 s on Body. The cause was ending the opening in a low-priority step, which only Home needs. The last commit limits it to Home. Final build, reopening with saved copies, 6 rounds: Body 11.4 s (6.9-14.3) against develop's 10.4 s (7.6-10.9), Training 9.2 s (7.0-17.2) against develop's 10.8 s (6.3-16.6). These overlap, at a load of 60 to 75, so a small difference on Body cannot be ruled out. Worth repeating on a quiet machine.

**Section 12** (the phone's own copy sooner), built separately and measured only: no gain, so it is left out. Home's figures without and with it, 9 reopenings each, off the lane at a load near 50: sample-heavy 3,137 ms (2,424-5,551) and 3,462 ms (2,162-4,714); sample-regular 3,221 ms (2,815-5,104) and 3,842 ms (2,852-4,849).

## Evidence

`/tmp/relay-review/media/no-false-empty/`, 42 PNGs, looked at: before (develop) and after for six states at 360x780, 390x844 and 440x956, and after in dark at 390x844. Taken one commit before the head; the last commit changes timing only. Scripts and logs: `/tmp/relay-review/no-false-empty/`.

## Known gaps

- When nothing answers at all, Training asks for `/api/cardio` twice: two parts of the screen read it before any revision is known. With saved copies and everything hanging, Body's goals (4 times) and sizes (2 times) repeat too. Not compared with develop, and not caused by Try again.
- After 10 s without an answer, Start works from figures not yet confirmed. This is deliberate and in the technical reference.
- Reopening straight on Body may be slightly slower than develop; the machine was too busy to tell.
- Not tested on a real phone, in Safari, or with a screen reader.

## Seen on develop too, not changed

- In the light theme the red error box is drawn dark (develop's "Could not load your saved layout" looks the same).
- With every answer held back 1.5 s, the weekly review popup can open on an account marked as having seen it today. It opened once on develop and in earlier runs on this branch. Cause not looked into.

## Mobile

No file under `mobile/` changed, and the app imports none of the changed modules, so no `PARITY.md` entry. Suggestion, not tested on Android/iOS: when the app's screens are next touched, use `homePendingReads.ts` for the same wording.

## Draft pull request

**Title:** Say what could not be loaded instead of looking empty

**Merge #680 first**; this branch contains it. #681 merges cleanly beside it.

### What changed and why

When the server was slow or a read failed, Home, Training and Body could tell someone with years of training "Log your first session", "0 workouts logged" or "Your log is empty". On a slow device this also flashed up on ordinary openings.

- Each screen now knows which of its reads are waiting, shown or failed, and only calls an account empty once the answer says so.
- A failed read shows "Could not load your …" with **Try again**. After 10 seconds it says "Still loading your …". Saved copies are still shown first.
- Start is always reachable, and trying again replaces the earlier requests.
- "Start a block" no longer blinks while blocks are read again.
- Training and Body open behind an outline of their own, and Training's calendar no longer jumps when "Cardio this week" arrives.

### How it was verified and how to try it

- Slow openings that showed a false sentence, 9 each for two accounts: develop 8 of 18, this branch 0 of 18.
- Each read failing alone, all failing, each hanging and all hanging: the right message on every tab, and Start works. Offline with and without saved copies too.
- A new account made through the sign-up form sees the same screens as before once loaded.
- Training's layout shift: 0.145 before, 0 after.
- Related tests, typecheck, lint, formatting and the build pass.

To try it: in the browser's developer tools, block `/api/workouts/snapshot`, clear the site's IndexedDB and reload. Home and Training say the workouts could not be loaded; unblock it and press Try again.

### Risks

- `App.tsx`'s refresh changed: a newer refresh now ends the older one's requests, and a failure is recorded per read.
- After 10 seconds without an answer, a workout can be started before the figures are confirmed.
- No API or stored data changes.

### Android and iOS

Suggestion, not tested on Android/iOS: reuse the same rule and wording when those screens are next changed.

Platforms: web

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

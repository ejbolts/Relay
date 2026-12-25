# A5 · Back goes one place back

Branch `feature/back-one-place`, head c5671d0f. Stacked on A4 (`feature/back-closes-menus`) and A9 (`feature/keep-unsaved-split`, #702), both merged in. Worktree `/home/user/wt/back-one-place`, ports 8361 (old: A4 + A9) and 8362 (new). Scripts and logs: `/tmp/relay-review/back-one-place/`.

## Status, 25 Dec 03:30 UTC: works on its own, NOT ready for review: it has to contain #735 first
**Done and pushed (c5671d0f, tree clean):** the split editor fault and three others (below), all cases, pictures, wrap check, PR text. Servers stopped.
**Left, in this order:**
1. `git merge origin/feature/joining-keeps-edits` (#735). App.tsx conflicts in `navigateBack`, `restoreNavigation`, `leaveWorkoutEditor`; a resolution is in `/tmp/relay-review/rv-joining/merge-back-one-place.patch` (made on 91f36173 or earlier: keep `closeTopOverlay(stay)`, which puts the entry back before anything closes).
2. `AppHistory.back()` does nothing while the app's own step (`step.follows` false) is on its way, so a save that finishes then stays on `#log` ("leaves the editor alone when joining is refused" fails). Idea: remember the wish on `step` and go one further once `arrived` has settled; a second tap on the arrow must still count once. Unit test in `appHistory.test.ts` first, red.
3. In the browser again: joining a friend's workout by link with an unsaved past workout, `save.mjs`, `cases.mjs`, `friend.mjs`, `link.mjs`; then `tsc`, the related tests, a new build.
4. `merge-order.py --only none --pairs feature/back-one-place` with the pull requests from #729 on; PR text: add #735 to "Merge first".
**Next command:** `cd /home/user/wt/back-one-place && git fetch origin && git merge origin/feature/joining-keeps-edits`; servers: `bash /tmp/relay-review/back-one-place/restart.sh 8362` (8361 is the old build). Heavy commands through `/tmp/relay-review/heavy.sh`.
Another builder's script clicked in my old build's `sample-heavy` account from 02:08 to 02:13. No comparison used it: the dark `sample-heavy` run was on the new build only.

## What is in it
- `appHistory.ts` (new) keeps the browser's history in order: Home once at the bottom, a tab above it, then what was opened from there. An exercise, a settings page, Edit Home, and a popup or menu open on Home have entries of their own. Going to another tab steps back over the entries above; one step runs at a time, and a tap during the step is put in order when it lands.
- `HomeEditGuard.tsx`, `settingsGroups.ts` (new). `App.tsx`, `ProgressScreen.tsx`, `HistoryScreen.tsx`, `SettingsHub.tsx`, `overlayBack.ts`, `PopupDialog.tsx`, `useHomeLayout.ts` changed.
- The old build is A4 + A9, so the gain below is what those two do not already give.
- No PARITY line: by its source the native app returns from a tab to Home and asks before leaving Edit Home. Read, not run.

## Cases, old and new build (`node cases.mjs <port> 390x844`, sample-regular)
"Leaves" means that Back closed the app or left the page.

| Case | Old | New |
| --- | --- | --- |
| 1 Training, Social or Body, then Back | leaves | Home, then leaves |
| 2 Exercise from the list, Back | Sessions | the list, then Home |
| 2 Exercise from the list, arrow | the list; next Back Sessions | the list; next Back Home |
| 3 Settings page, Back | Home | Settings, then Home |
| 3 Settings page, arrow | Settings | Settings |
| 4 Workout minimised (three times), Back | the workout opens again | leaves, from Home |
| 5 Menu open in the workout, Back | closes the menu, then Home | the same |
| 6 Exercise opened in a workout, arrow | the list of exercises | the workout |
| 7 Edit Home, Back | leaves | Home |
| 7 Edit Home with a change, Back | leaves, change lost | asks; Keep editing or Discard |
| 7 Edit Home, Escape | nothing | Home (asks after a change) |
| 8 Popup on Home straight after opening, Back | leaves | closes the popup, then leaves |
| 9 Sessions, Exercises, Sessions, Exercises tapped, Back | replays each section | Home |
| Reload on Training, Social, Body, workout | kept | kept |
| Reload on an exercise or a settings page | lost, the list shows | kept; Back and arrow still work |
| Reload in Edit Home | Home | Home |
| Home and Training 0, 30, 90 ms apart; Home, Training, Home; Home three times | Back leaves | right screen; Back goes Home, then leaves |
| Exercise, then Social, Body, Training 20 ms apart | Back leaves | the exercise; Back Home |
| Home and Resume workout at the same moment | next Backs Home, workout | next Backs Home, leaves |
| Exercise's arrow tapped twice at once; Back twice 60 ms apart | the list; leaves | the list; Home |
| A popup opens as Home is tapped | stays open | stays open |
| Workout finished, Back on its summary | closes it; the next Back does nothing | closes it; the next leaves |
| Workout discarded, Back | does nothing | leaves, from Home |
| Forward after Back from a tab, exercise, settings page, workout or Edit Home | only for exercise, settings page, workout | returns to it |
| Forward after tapping Home or minimising | stays on Home | stays on Home |
| Exercise from a past workout, Back | Sessions, card closed | Sessions, card still open |
| Record on Home, arrow | the list of exercises | Home |
| Friend's profile, past workout's editor, app opened on `#training`: Back from the tab | leaves | Home |
| Profile, Training, Home, Back | Profile | leaves |
| App guide, Back six times | one page each | one page each |

All 60 cases pass at 91f36173 at 390x844 (`z-390-a.txt`, `z-390-b.txt`, `z-390-c.txt`; the run was cut in two by a restart of the machine). `p_finish_closed` needs a fresh server, because the day's workout can be finished only once. 17 main cases also pass at 360x780. 11 each at 440x956 (sample-edge), 390x844 dark (sample-heavy) and 1440x900. The last commit changes only what happens when a link or a typed address arrives; on that head the split editor, the app opened on `#training`, a friend's link and the same address opened again were repeated (`y-390.txt`, `link.mjs 8362 address`); the whole set was not.

## Checks on the final code
- `tsc -b`, eslint on the changed files, prettier and the full build pass.
- 15 related test files at 91f36173: 433 of 433 pass, all of AppWorkoutRecovery among them. On the head (c5671d0f): AppBackNavigation, AppLaunchPrompts, appHistory, overlayBack, 70 of 70. The other related files ran earlier: 531 of 532 passed in 27 files (the one is explained below).
- `mobile/`: typecheck passes; 7 related Jest suites, 138 tests pass. No file in `mobile/` changed, and no module it imports has changed since.
- **While something is being saved** (`save.mjs`, each save held back 3 s). Past workout: Back goes to Training, the save goes through, the next Back is Home. Split and Edit Home: Back waits, then Home shows; the old build leaves the app from Edit Home. Finished workout: Back lands on Home and its summary opens.
- **A question over a popup** (an exercise's note in the workout): Back asks, Back closes the question, Back asks again, Discard leaves the workout open. Same on both builds.
- **From a notification** (`link.mjs`, `#log` and `#history` opened through the service worker, from seven places): Back goes to the place before it, Home, then leaves. The address already open, opened again, keeps its place (on c5671d0f).
- **From a friend's link** (`friend.mjs`): in a new tab Back and the arrow go Home, then leave. In the open app on Training, Back goes to Home and then to Training; the old build does the same.
- **Twice quickly:** Back twice 60 ms apart, arrow twice at once, tabs 0 to 90 ms apart: each lands in the right place.
- **Swipes:** A4's `layers.mjs` and `edge.mjs` with simulated touches: an Android swipe, an installed iPhone app's edge swipe, given up half way, diagonal, two fingers, a long press. The first closes the open menu, the next puts the workout away (Android) or changes the page. As on A4, except that Body now goes Home. Chromium only, no phone.
- **The browser's own Back** (Alt+Left as a real key in a headed Chromium, which may skip entries a page adds without a tap; `realback.mjs`): 8 ways, all as in the table.
- **Two layers** (`z-layers2.txt`): details with a menu, a popup over details, Back and Escape three times each: one at a time.
- **A9's four ways out of the split editor** (arrow, Escape, phone Back, all splits): unchanged, changed, Keep editing, Back on the question, Discard: all right (`z-a9.txt`).
- Wrap check, settings and exercise at 320 to 440: 0 new, 4 fixed.
- Merge order with the 52 pull requests up to #728, at 00:58: no conflicting pair (`merge-order.txt`). **#735 conflicts** (see Status). `develop`, #685 and #702 have nothing newer.
- Loads before Home: 273.9 KB before, 276.4 KB now (compressed; App, index and what they import). The history itself has to be there from the start.

**The AppWorkoutRecovery failure is not from this change.** Alone or with its group it passed on both builds in 3 of 3 paired runs, then again in 3 of 3, and in one paired run on the loaded machine it failed on both at the same moment, although it was given 30 seconds. While a save is slow, the app's timed revision check runs in between; the test's stand-in server then still answers "initial" and the app reads once more. That is how I explain it from the code; I did not catch the call order of a failing run.

## Found and fixed since the pause
1. With the CSV guide open in Data & connections, the arrow opened that page again at once: Settings asks for it in an effect, and the callback was new on every render. Test in AppLaunchPrompts; it fails on the earlier code.
2. In the app guide, the second Back on Home left the app with the guide open. A popup that stays open while the screen behind it becomes Home now has its entry too. Test in AppBackNavigation; it fails without the line.

3. **Back from the split editor left the app** (the open question). With nothing changed, Back closes the editor, and closing it steps back itself. The browser had already gone one entry back, so the two steps together left the app: every time, also as the first action. The old build does not do this, so it was mine. The entry is now put back before anything closes (`closeTopOverlay(first)`), which covers every full-screen editor. Test in AppBackNavigation ("shows Home on Back, which closing the editor asks for too"); it fails without the fix.
4. **Home left the app after the open address was opened again** (Training open, `#training` as a link). The browser puts the same address in place of its entry, the app counted a new one, and Home stepped back too far. The old build did not do this. Test in `appHistory.test.ts`; it fails without the fix.

**Seen, not changed:** a notification tapped while a popup is open on Home only closes the popup; the workout does not open. The old build does the same. Two Backs in the very same instant (one script step) with a menu open in the workout leave the app; 60 ms apart they close the menu and put the workout away.

## Existing tests changed on purpose
`AppMachinePhotos`, `AppWorkoutRecovery` and `AppBackNavigation` wait for the arrow's step back. `AppWorkoutRecovery` and `AppTipTargets` expect a settings page's own name. `AppBackNavigation` and `AppWorkoutControls` expect `home: 0` in the entry.

## Known gaps
- Cardio's log and trend pages lie over Training: Back leaves Training.
- The split library and its editor share one entry.
- App opened by a link straight on a screen: Back leaves the app, as before; after one visit to Home it is in order.
- After an exercise is merged into another, its page has no entry of the new name: a reload shows the list.

## What a reviewer should attack
- `appHistory.ts`: `settle`, `stay` and `leftFor` with taps during a step; a step the browser never takes (given up after 2 seconds).
- Popups that open by themselves on Home (weekly review, unlocks, update), and one opened from another.
- Sign out and in as someone else; two browser tabs of the app; an installed app on Android and the iPhone's edge swipe.
- Discard in the split editor and in a past workout by Back, by Forward and by the tab bar.

## Pictures (`/tmp/relay-review/media/back-one-place/`)
Looked at, all taken on the final build. `settings-appearance`, `settings-appearance-back`, `training-exercise-back`: before and after at 360x780, 390x844, 440x956. `home-edit-back`: after only, as Back left the app before. All four also in dark at 390x844. The 1440x900 ones are from the build before the last two fixes.
In the first round one picture still showed Appearance after Back. The reward popup of a fresh account can open over any tab, so I take it that it opened just then and Back closed it. I did not catch it in a log; 9 further runs on the same build went back to Settings.

## PR text
`/tmp/relay-review/pr/back-one-place.md`, title "Back goes one place back".

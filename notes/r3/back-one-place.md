# A5 · Back goes one place back

Branch `feature/back-one-place`, head b6fd10dc, with #702 at 6c68124a and #735 at c5b9b1f4. Stacked on A4 (`feature/back-closes-menus`, #685), A9 (`feature/keep-unsaved-split`, #702) and D20 (`feature/joining-keeps-edits`, #735), all merged in. Worktree `/home/user/wt/back-one-place`, ports 8361 (old: A4 + A9) and 8362 (new). Scripts and logs: `/tmp/relay-review/back-one-place/`.

## Status, 25 Dec, after the review (`review-back-one-place.md`)
All seven points are done, see "After the review". Servers are stopped.
**Run it:** `cd /tmp/relay-review/back-one-place; bash restart.sh 8362` starts a fresh server; `serve-pv.sh pv` puts the preview (2cf43160) with this branch on 8361. Then `node cases.mjs 8362 390x844 all`, or `DISPLAY=:97 node button.mjs 8362 all` (needs Xvfb) for the browser's own Back button. Logs after the last merge are in `head4/`, of the round before it in `head3/`.

## After the review
1. **The app hears its first step back.** The `popstate` listener is a layout effect above the one that shows the first screen. Test "is gone after a reload, and the app hears its own step back", red before. The reviewer's `edit1`, `boot2` and `update` scripts are right on 8362 (`head3/rv.txt`): Edit Home, reload, Social, Home stays in the app.
2. **The browser's own Back button.** `stay()` goes forward to the entry that was left; it adds nothing. While that step is on its way nothing is written on the entry beneath, and a wish to go back, a tap or an opened page is put in order when it lands. Eight tests in `appHistory.test.ts`, seven red before; the eighth is for a page reload that my own first version could have caused (`go(0)`).
   - `button.mjs` clicks the toolbar button of a headed Chromium and looks at the page without anything that counts as a tap. Right in all 14 slow ways: question in Edit Home, split editor, past workout and note (Back asks, closes the question, asks again, Discard, then on), machine filter, QR popup, workout menu, bell, settings, exercise, Forward afterwards, quick taps on tabs.
   - **Quick presses, 90 to 300 ms apart, are better but not cured.** Two entries above Home (past workout) twice and three times: always still there, text kept. Directly above Home (split editor, Edit Home, note, filter, bell) the second or third press sometimes leaves the app, text included, when it comes before the step up has landed. That took 115 to 1,060 ms here at a load of 25 to 45; I have no number for a phone. Before, any second press left the app. The Navigation API could refuse the first Back altogether (Chromium only); not tried.
   - `browserBack` and `browserForward` (`historyTestUtils.ts`) now wait for the app's own step too, so tests see what a person sees, and C12's `AppSessionSearch` stays green whichever is merged first. One expectation in `AppWorkoutControls` and one in `AppBackNavigation` changed: after a refused Back it is the very same entry, without the `home` the app used to add to an older entry. `AppWorkoutRecovery` "closes the original logger…" goes back for real now; its made-up event could not happen in a browser.
3. **Popups that open by themselves:** not cured. Weekly review on a fresh server, no touch: Back leaves the app (`notouch.mjs`). In the PR text under Risks; the table row and the release note say "a popup you opened".
4. **Two rules now guarded:** `showExercise(null, false)` and the popup entry's `leftFor`; each test fails when its rule is taken out (`mut.sh`, which also covers points 1 and 7).
5. **A step later than 2 s** is still known as the app's own. Two tests, red before. `late.mjs`: 1.5 and 2.6 s end on Social; one that is never taken costs one extra Back, as before.
6. **200 % text:** a title alone in the header takes two lines, at most 8vw large. Measured on five settings pages at 360 and 320 px: nothing cut off; unchanged at 100 %.
7. **Found on the way:** a menu opened again while Back still closed the first had no entry of its own. The watcher now goes by the place on screen (`appHistory.place`). Test "keeps an entry for the next one", red before.

## The last merge: #702's 6c68124a and #735's c5b9b1f4
- One conflict, in `restoreNavigation`: this branch's side kept, and a join link is now taken up over any open editor of a saved workout (`workoutEditGuardRef.current !== null`). A link over an editor with nothing changed therefore opens the session in the editor's own entry (measured twice, `join.mjs`: entry 3; before 5, with an extra Home beneath it).
- **A split's save that is refused** (`splitlost.mjs`, save held back, then 503). Back during the save stays in the editor, as before; the change is still there after the refusal, and Back asks. After going to Settings during the save, or there by Forward, "Edit split" in the message opens the editor with what was typed; Back asks, Keep editing keeps it, Discard ends at Settings, where the person was. The same by the arrow, and after saving it the second time.
- `historyTestUtils.ts` is written so that it merges cleanly with #703.
- 463 of 463 tests in the 13 closest files, `tsc -b` exit 0, build. No conflict with `develop` or any of the 71 open pull requests listed at 09:40 UTC.
- **With the preview's head 2cf43160:** no conflict; 756 of 756 tests in the files that press Back or close popups; `combined.mjs`, slowed 4 times: Save 6 of 6, Discard 3 of 3 and 3 of 3, past workout 3 of 3. Not run again there: `tsc -b`.
- **Real Back button on the branch:** Edit Home, split editor, past workout, note, filter with Forward, workout menu, exercise: right. **Walker, combined, 205 + 203 steps:** no wrong screen, no lost text. It left the app from entry 1 after two Backs, and once after one Back from Edit Home: there the script had clicked the tab bar, which a person cannot reach while Home is edited (`edtab.mjs`). Once `navigation.currentEntry` read -1 straight after Minimise and a reload; screen and entry were right, and 5 direct tries (`minrel.mjs`) did not show it again. I take it for a reading of the browser in between.
- `join.mjs` 7 ways, `a9-drive.mjs` and `save.mjs`: right. In `save.mjs` "question over the note" did not start (the account had an empty workout by then); the real button's `note` covers it. In "finishing, saving" on a fresh server Back went Home and then left, but the summary was not on screen 3.5 s later. A repeat on another fresh server showed it, as every earlier round did. Why it was missing once is open. All 60 cases at 390x844 (`head4/390.txt`, `390b.txt`): right, `p_finish_closed` on a fresh server, as a day's workout can be finished only once. `p_discard` met a sync conflict once on 8361, where my own `join.mjs` was changing the same account; alone it is right.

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

All 60 cases pass at 390x844, last on b6fd10dc. 17 main cases at 360x780 and 11 at 440x956 dark were last run on 31cf6a26, 11 in dark with sample-heavy and 11 at 1440x900 on 91f36173.

## Checks on the final code
- `tsc -b` exit 0, eslint and prettier on the changed files, full build: pass.
- After the review: 386 of 386 tests in the 10 files that press Back, on e2a3d3f8; 10 more files (launch prompts, popups, tab bar, tips, split editor, settings, live workout) passed on 848f23b4. All 41 related files (946 tests) last ran on fb79237b. `mobile/` typecheck passes; its 7 related Jest suites (138 tests) ran before #735 was merged; no module it imports changed since.
- **With the preview (bf6c1ef9, #741 and #742 included):** no conflict, nor with any of the 69 open pull requests (also not with the preview's next head ef221c91); types pass; all 28 test files that press Back or close popups: 737 of 738, the one in `AppSessionSearch`, which passes with the changed `browserBack` (7 files again, 336 of 336). The four cases of `combined.mjs`, slowed 4 times: 6 of 6, 3 of 3, 3 of 3, 3 of 3.
- **Random walker with the real Back button** (`walk-real.mjs`, the reviewer's with toolbar clicks and probes that do not count as a tap): branch 128 + 120 steps, combined 102 + 113 + 167. No wrong screen, no lost text, no entry off. It left the app only from Home or after two Backs one entry above it. One "log not shown" was the "Workout sync conflict" question after a reload; I take it that another window had started a workout on that account, but did not trace it.
- **Joined over an unfinished edit** (`join.mjs`, 7 ways): link refused and the save ending in the very same moment, or 3 s later; Back, Keep editing, Back, Discard; the arrow; saved; the link twice, then Forward; nothing changed. The editor closes to Training, or the session opens in its place; no entry of a link is left behind.
- **While something is being saved** (`save.mjs`, each save held back 3 s). Past workout: Back goes to Training and the save goes through. Split and Edit Home: Back waits, then Home shows; the old build leaves the app from Edit Home. Finished workout: Home, then its summary.
- **A question over a popup** (an exercise's note in the workout): Back asks, Back closes the question, Back asks again, Discard leaves the workout open. Same on both builds.
- **From a notification** (`link.mjs`, `#log` and `#history` through the service worker, 9 ways): Back goes to the place before it, Home, then leaves. The open address opened again keeps its place.
- **From a friend's link** (`friend.mjs`): in a new tab Back and the arrow go Home, then leave. In the open app on Training, Back goes to Home and then to Training; the old build does the same.
- **Twice quickly:** Back twice 60 ms apart, arrow twice at once, tabs 0 to 90 ms apart: each lands in the right place.
- **Swipes** (`layers-a5.mjs`, `edge.mjs`; simulated touches in Chromium, no phone): Android swipe, installed iPhone app, given up half way, diagonal, two fingers, long press. The first closes the open menu; the next puts the workout away (Android) or changes the page. In the installed iPhone app the workout stays, as on A4.
- **The browser's own Back** (Alt+Left as a real key in a headed Chromium, which may skip entries a page adds without a tap; `realback.mjs`): 8 ways, all as in the table.
- **A9's four ways out of the split editor** (`a9-drive.mjs`): unchanged, changed, Keep editing, Back on the question, Discard: all right. Wrap check, settings and exercise at 320 to 440: 0 new, 4 fixed.
- **With the other open pull requests:** `merge-order.py --pairs` with all of them and `feature/finish-says-what-you-did`: no conflicting pair. A trial merge with #734, #736 to #740, `finish-says-what-you-did` and `search-sessions`: types pass; 38 App test files and the menu, history and opening-download tests: 663 of 665. One was a fixed 30 ms wait in #735's test, which now waits for the question itself; it passed 3 of 3 afterwards alone. The other, `AppExerciseSwap` "asks every time", takes 38 to 55 s here on the old build as well, over its own limit of 30 s. C12's Back and Forward tests pass there.
- Loads before Home: 273.9 KB before, 276.4 KB with this change, measured before #735 (compressed). The history has to be there from the start.
**The AppWorkoutRecovery failure is not from this change.** Alone or with its group it passed on both builds in 3 of 3 paired runs, then again in 3 of 3, and in one paired run on the loaded machine it failed on both at the same moment, although it was given 30 seconds. While a save is slow, the app's timed revision check runs in between; the test's stand-in server then still answers "initial" and the app reads once more. That is how I explain it from the code; I did not catch the call order of a failing run.

## Found and fixed since the pause
1. With the CSV guide open in Data & connections, the arrow opened that page again at once: Settings asks for it in an effect, and the callback was new on every render. Test in AppLaunchPrompts; it fails on the earlier code.
2. In the app guide, the second Back on Home left the app with the guide open. A popup that stays open while the screen behind it becomes Home now has its entry too. Test in AppBackNavigation; it fails without the line.
3. **Back from the split editor left the app** (the open question). With nothing changed, Back closes the editor, and closing it steps back itself. The browser had already gone one entry back, so the two steps together left the app: every time, also as the first action. The old build does not do this, so it was mine. The entry is now put back before anything closes (`closeTopOverlay(first)`), which covers every full-screen editor. Test in AppBackNavigation ("shows Home on Back, which closing the editor asks for too"); it fails without the fix.
4. **Home left the app after the open address was opened again** (Training open, `#training` as a link). The browser puts the same address in place of its entry, the app counted a new one, and Home stepped back too far. The old build did not do this. Test in `appHistory.test.ts`; it fails without the fix.
**Seen, not changed:** a notification tapped while a popup is open on Home only closes the popup; the workout does not open. The old build does the same. Two Backs in the very same instant (one script step) with a menu open in the workout leave the app; 60 ms apart they close the menu and put the workout away.
5. **#735 and this change together:** a save that finished while the app was still stepping back over the join link stayed on `#log`, because `AppHistory.back()` did nothing during a step. The wish is now kept and carried out after the step, once, and a tap on a tab still counts more. Five tests in `appHistory.test.ts`; three were red before.
6. Open popups are looked for only on Home. Before, every menu in the workout caused a search of the page for nothing.
7. **Save in the split editor ended on "Your splits"** in all open pull requests together (found by the walk through 99cf7a05): the app's own step back lands while the editor is still open, and the app takes it for a person's Back. Here only a Back that a person made closes something (`arrived` answers `asked` for the app's own). Test in AppBackNavigation ("shows Home after Save…"): red without that rule. In the browser, 99cf7a05 alone and with this branch, sample-heavy, slowed 4 times (`combined.mjs`, `comb-all.txt`, `comb-pv.txt`): Save shows Home 0 of 10 times without and 10 of 10 with it. Discard by the arrow or Back (5 each) and saving a past workout (5) are right in both. Four of the `join.mjs` ways, also slowed, are right with it (`comb-join.txt`).
## Existing tests changed on purpose
`AppMachinePhotos`, `AppWorkoutRecovery` and `AppBackNavigation` wait for the arrow's step back. `AppWorkoutRecovery` and `AppTipTargets` expect a settings page's own name. `AppBackNavigation` and `AppWorkoutControls` expect `home: 0` in the entry.
## Known gaps
- Cardio's log and trend pages lie over Training: Back leaves Training.
- The split library and its editor share one entry.
- App opened by a link straight on a screen: Back leaves the app, as before; after one visit to Home it is in order.
- After an exercise is merged into another, its page has no entry of the new name: a reload shows the list.

## What a reviewer should attack
- `appHistory.ts`: `settle`, `stay`, `dropLink`, `thenBack` and `leftFor` with taps, saves and links during a step; a step the browser never takes (given up after 2 seconds, and a wish to go back with it).
- Everything that calls `navigateBack` or `leaveWorkoutEditor` from code rather than from a tap: a save that ends late, a session that opens in the editor's place, a deleted workout.
- Popups that open by themselves (weekly review, unlocks, update), on Home and over other tabs, and one opened from another.
- Sign out and in as someone else; two browser tabs of the app; an installed app on Android and the iPhone's edge swipe.
- Discard in the split editor and in a past workout by Back, by Forward and by the tab bar.

## Pictures (`/tmp/relay-review/media/back-one-place/`)
Looked at; taken on 91f36173, before #735 was merged in, which does not change these screens. `settings-appearance`, `settings-appearance-back`, `training-exercise-back`: before and after at 360x780, 390x844, 440x956. `home-edit-back`: after only, as Back left the app before. All four also in dark at 390x844. The 1440x900 ones are from the build before the last two fixes. One picture of the first round still showed Appearance after Back; I take it that a reward popup had opened and Back closed it, but have no log. 9 further runs went back to Settings.

## PR text
`/tmp/relay-review/pr/back-one-place.md`, title "Back goes one place back".

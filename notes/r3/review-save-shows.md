# Review of E2 "After a save, never the old numbers" (feature/save-shows-at-once, 5f6d3db3)
**Verdict: merge after fixes.** F6 and F1 must be fixed first. "Parents" = the three parent branches merged (a77c64a4). Sample accounts only; scripts in /tmp/relay-review/rev-save/.

## Must fix
- **F6, new with E2: when the server stops answering after any save, screens wait 20 s, even while the app says Offline.** Weigh-in saved and re-read on a good line, then every request hangs: Training split 20.2 s of "Loading splits..." (parents 0.2 s), an exercise page opened before 21.0 s (4.9 s) (hang.mjs, picture s6-sheet.png). Home and Social fine.
  - A live workout cannot be finished either after reopening the app: "Workout types are still loading" until 21.0 s; on the parents that message was gone at 4.8 s (types.mjs; here I set the last-save mark by hand instead of saving; 1 run each).
  - Cause: frontend/src/api.ts:500-506 lets an older copy through only when `navigator.onLine` is false, and the 20 s wait (`OLDER_COPY_AFTER_MS`) does not end when the connection check fails. One save of anything makes every copy not read since "older" (a weigh-in ages the split).
  - Tried: letting old copies through at `phase === 'offline'` is not enough (still 20.0 s). Not finished: `phase !== 'online'`, also ending the wait early. Other ways: age per area, or show `api.saved` first as other screens do.
- **F1: a cardio edit still turns back into the old number.** 8 s line: open the app, Training > Exercises > Running, edit within 8 s, Save: 51 to 37 at 4.4 s, back to 51 at 9.3 s, right at 28.9 s (cnat.mjs). `showSessions` (CardioScreen.tsx:401) does not raise `loadRequestRef`, so the read already under way still wins. Raising it there cured it in the browser. Needs a test with a read held over the save.

## Should fix
- **F2, new with E2: forms that wait for the refresh stay busy longer.** Every answer 10 s: Home's Skip off for 21.1 s (parents 14.5), weight goal on "Saving..." 21.2 s (14.6), hiding an exercise 21.3 s (14.6). BodyCompositionScreen.tsx:340, App.tsx moveSplit, ProgressScreen.tsx:243, TrainingPreferencesPanel.tsx:67.
- **F3: a saved weight goal goes back to the old goal.** 10 s line: 77.5 saved, 73.7 again at 20.6 s, right at 30.6 s; on a 3 s line for about 3 s, there also on the parents. BodyCompositionScreen.tsx:214-225, 338: the old copy is shown first. Remember the saved goal as the other saves do.
- **F4 (lead's question b) not cured, also on develop:** bodyMeasurementStore.ts `publish` raises `revision`, so an older answer arriving first shuts out the newer one: 116 of 200 random rounds wrong (parents 112). E2's new `readAnswered` check changes nothing: taken out, all 123 tests stay green. Count local changes and published reads apart.
- **F5, when merging #722 (af6dcb50):** keep both guards, but take `askedAt` in `listCachedWorkouts` after `askRevision()`, beside the number. A plain merge passes all 24 tests and still kept older workouts in 6 of 500 random rounds; moved: 0 of 500. `askedAt` alone fails 4 of #722's tests. Add a test for the mixed case.
- **Tests that do not guard:** taking out `changeSavedExercise` in ProgressScreen (29 of 29 green) or `verifyConnection` in the api.ts wait (123 green) turns nothing red.
- **Texts:** until F1, F3 and F6 are fixed the release note ("a slow connection no longer brings back the old numbers") and the PR text ("Every screen opens within half a second", "One limit... only on a screen that has nothing to show yet") are not true.

## Optional
- With #733: Undo lowers the cardio count, `dashboardWithoutDeleted` (confirmedSaves.ts:64) raises it again until the server answers. Use #733's rule once both are in.

## Checked and fine
- Lead's question a: `readSaved` copies (exercises, dashboard, routines, records): wrong 69 of 200 rounds on the parents, 0 of 200 on E2, 70 with the guard out.
- Browser, answers 0.05 to 9 s in any order, 7 seeds of edits, deletes and Undo: never went back, copy = server, offline reopening right; the parents went wrong for up to 20 s.
- Save refused (422), failed (500, 503) or answer lost: editor stays open with the typed value and an error, list keeps the server's number, after a lost answer the saved value follows. Delete refused (409, 500): the workout comes back with a notice.
- Two tabs, a change from another device, page clock 1 h back and 1 h on: the newer value arrived each time (at most 0.7 s) and was in the copy.
- Sign out and in as another account with an edit saved and reads under way (9 s): nothing of the first account on screen or in the copies.
- Live workout open while a weigh-in is saved on a 6 s line, then a reload: ticked sets unchanged.
- Speed, sample-heavy, 4x slowed CPU, 4 alternating rounds on fresh samples: Save to new value 548 ms (parents 532), longest long task 128 (130), memory 40 MB (40). A first run looked worse; its samples were unequal, so I dropped it. Own gzip count of the three start files: +2.4 KB.
- Taking parts out turns tests red for: noteSave, copy guard, 304 note, awaitDeletion, deleting, cancelDeletion, the edit note, showSession.
- No backend file changed. Merged in a throwaway copy with #707 #716 #733 #737 #739 #741 #742 #746 #747: no conflict, tsc clean, 203 tests in 15 files pass.
- The unknown dialog: probably the "Weekly review" popup. It opened after a reload on E2 and on the parents, although this week was already marked as seen (checked on E2). E2 does not touch its code. Cause not proven; the builder's own dialog cannot be confirmed.

## Not checked
- Several workouts finished offline, their order on reconnecting, no doubles: my script never got a workout finished.
- Browser Back during Undo or a save on E2 (ran on the parents only); signing out during Undo or a late save.
- Merge of exercises and machine settings in the browser; calendar-keyboard merge; the PR's pictures. A real device clock change (only the page's clock was moved).
- Left behind: two sample-data folders, /tmp/relay-serve-8421-dEom and /tmp/relay-serve-8422-fEIr, from servers the restart cut off (their times fit mine). My servers and worktrees are gone.

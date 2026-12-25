# Recheck of #702 (6c68124a) and #735 (c5b9b1f4), 25 Dec, 09:56 to 10:33 UTC

**#702: fixed, with a list.** The late start no longer covers a split being saved; own taps open at once; "Edit split" brings everything back and stores it once under the same split.
1. Should fix: at 200 % text the message cannot be read (320 to 430 px: the sentence is gone, only "Edit split" shows; the close button is cut off up to 370 px). 150 % cut up to 360 px, 175 % up to 370 px. `frontend/src/toast.css` `.toast`, `.toast-text`. Shared layout, older than this change.
2. Should fix: the draft goes with the message after 7 s, also when the save fails while another app is in front. The message does not say so. `App.tsx:2196` offerSplitDraft.
3. Should decide: new split, save arrived, answer lost: "Your split wasn't saved." is untrue and saving again makes a second split. `RoutinePanel.tsx:328`, `backend/app/routines.py:277`. The create call without a key is older.
4. Optional: split deleted on another device: draft returns but every save says "Split not found.". "Discard changes?" on Home about an earlier workout does not say of what; "Keep editing" stays on Home (`App.tsx:1979`).

**#735: fixed.** Optional: "Save or discard your changes to train with ..." stays up to 5 s over the session that has just opened, and also shows when nothing was changed.

**Preview, not from round 4:** saving an ordinary split edit leaves the split library open instead of Home: preview 9 of 10, preview + #702 7 of 10; develop, #702 + #735, and the preview merged with feature/back-one-place (e42e0366) 0 of 10. On preview + both, one of two joins during a successful split save did not open its session within the 2.5 s watched; same cause is likely, not proven. feature/back-one-place therefore has to go with it.

Not tested: photo popup, reps field (script did not find it), a real phone, notification taps, 409 and "answer lost" for join, Safari.
Worktrees and servers are removed. Log of the work:
- 10:03: new tests on the old code: #702 8 of 12 fail, #735 5 of 6 fail (as the texts say). Review's own patches on the new code: running.
- Servers: 8555 #702, 8556 #735, 8557 both, 8558 preview+#702. No new conflict with the 70 open refs for either (merge-tree, before vs after); both are inside feature/back-one-place b6fd10dc.
- 10:08 #735 browser: name and note, cancel and save: kept, session opens once, stored. Leftover: the message "Save or discard your changes to train with ..." stays up to 5 s over the session that has just opened (name/cancel). Optional.
- 10:08 #702 browser, both merged: network failure -> message -> Edit split -> same PUT body once, one split, back to Settings.
- 10:11 #702, both merged, own tap then failure: 422, 409, no connection: message, draft as typed, second save same request once, one split. Split deleted on another device: draft comes back, every save says "Split not found." and the typed split has no way out (same inside the editor before the case).
- 10:11 #702 FINDING: a NEW split whose first save reached the server but whose answer was lost: message says "wasn't saved", Edit split + Save stores a second copy (splits 0 -> 2 "Typed lost"). backend/app/routines.py:277 (POST has no key), frontend/src/RoutinePanel.tsx:328. Check whether develop does the same in the editor.
- 10:11 #735 swap / superset / name / note cancel: fine.
- 10:16 tests: both merged 255 of 255 (AppOpeningData, AppJoinDuringEdit, AppWorkoutRecovery, RoutinePanel), preview+#702 286 of 286, review's own two patches pass on the new code. Types: four builds with tsc -b exit 0.
- 10:16 #735 in the app: name, note, swap (also through "browse all"), superset, reorder, picker: cancel and save, each: popup and text stay, change waits for Save workout, stored, session opens once, same history length.
- 10:16 #702: message is up 7.2 s untouched; afterwards the typed split is gone. Forward (the real way out for a person) works, Back in the returned editor asks, Discard leads back to Settings, Forward later opens the stored split. Browser Back twice during a save: editor stays.
- 10:16 #702 FINDING (small): an earlier workout whose save failed behind another screen; Start on Home now asks "Discard changes?" (before: dropped without a word) but does not say of what, and "Keep editing" only closes the question and leaves you on Home, not in the editor. App.tsx:1979, WorkoutLoggerScreen.tsx:632.
- NOTE: scripts sharing one server disturbed each other's session (same account), join-during-split-save is being repeated alone.
- 10:19 correction: my first preview copy held #702 but the older #735; rebuilt with both. (286 of 286 above was preview + #702 only.)
- 10:19 #702 over a running workout: workout bar opens at once, message shows over the workout, Edit split -> saved -> back in the workout. Signing out while a save is on its way: nothing is offered on the sign-in page.
- 10:19 #702: a save that fails while the phone shows another app: after 9 s the message is gone unseen and the split with it. Nothing says so later. (App.tsx:2196 offerSplitDraft, Toast.tsx countdown runs while hidden.)
- 10:19 #735: delete workout (cancel and delete), muscle credits: fine, session opens once.
- 10:19 seen once on preview+#702: Edit split -> Save left the library open instead of going back (Back closes the still open editor first). Checking whether develop does it too (f1.mjs).
- 10:21 #702 FINDING (fix needed): the message at 200 % text cannot be read. 320 to 430 px: the sentence gets 0 to 40 px and is invisible or "Yo ur s...", only "Edit split" is left; up to 370 px the close button is cut off. 100 %: fine at all 13 widths (two lines up to 360 px). Picture c1-sheet.png. frontend/src/toast.css `.toast` / `.toast-text` (flex: 1, min-width: 0, no wrap); App.tsx:2204. Cause is the shared toast layout, but this message is the only way back to the typed split.
- 10:21 develop: Edit split -> Save, 10 of 10 back to Home.
- 10:24 **FINDING, both with the preview: Edit split -> change -> Save leaves the split library open instead of going back to Home, 7 of 10 (preview 2cf43160 + #702 6c68124a). develop 10 of 10 right, #702+#735 10 of 10 right.** Checking whether the preview does it without the new #702.
- 10:24 #702 message by text size: 125 % fine; 150 % cut at 320 to 360 px (6+ lines, 3 shown); 175 % cut up to 430 px; 200 % unreadable up to 430 px.
- 10:24 #735 with no workout running: name, note, picker + cancel: start sheet shows, stays.
- 10:28 **"Library stays open after Save" is in the preview as it stands** (served /home/user/wt/preview, build of 03:40, older #702: 9 of 10 wrong; preview + new #702 7 of 10 wrong; develop and #702+#735 0 of 10). Not from round 4. Log: the app's own history.back() answers (popstate) while the saved editor is still in the page, so closeTopOverlay() takes it for a Back on the editor and puts #split back. RoutinePanel.tsx:328-371 editorClosed -> App.tsx navigateBack -> restoreNavigation. Nothing is lost; the person has to press Back once more. Remedy: step back after the editor has left the page, or let restoreNavigation skip closeTopOverlay for the app's own step.
- 10:28 preview + both: AppOpeningData + AppJoinDuringEdit 85 of 85; type check in the build exit 0.
- 10:30 my own slip: for the "library stays open" comparison I served /home/user/wt/preview and, for a minute, /home/user/wt/back-one-place-pv directly on 8555 instead of a detached copy of mine. Data was a private temp copy, tracked files are unchanged in both. Python wrote cache files into preview/backend/app/__pycache__ (git-ignored); left alone. Both servers stopped.
- 10:32 typed fields without a popup (weight, notes, date, duration), expired code, friend ends the session, offline join: right. Late start and join answer over the same open name popup, both orders, Cancel and Save: 14 of 14; one thing open, name stored.
- 10:32 join during a split save (#702 + #735): save ok and save failed, link before and during: right, session once. The "Training with ..." message lies over Save for its 3 s; a script's mouse resting there kept it.

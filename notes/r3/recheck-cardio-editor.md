# Recheck of A15 `feature/editing-cardio-shows-cardio` @ 77004a8c (delta since 1a4c00c0)

**Verdict (10:02 UTC): merge after fixes.** The four earlier points are cured.
1. **Must:** a refused time must leave a suggested set suggested (keep `fromPrevious` when the old time comes back), with a test. `CardioSetFields.tsx:57-60`, `workoutAutoSave.ts:24-25`.
2. **Must:** conflicts with #737 (import line, `WorkoutLoggerScreen.tsx:118`) and #738 (release note line). Import beside `./CardioSetFields`, note line after "Same numbers everywhere": tried, no conflict with any of the 70 open ones.
3. **Must (text):** "It doesn't look inside fields" (it does, `field-clip`); "nothing is saved or ticked until..." (the unfinished-workout save uses the old time).
4. Should: Back with only a refused time closes without "Discard changes?"; "Add set" in the form's menu drops the refused text silently.
5. Optional: "7.30" is 7:18 (a number pad has no ":"); 100 digits show as 1.67e+98; message on two lines at 320 px in the rows.

Not tested: view-only page, the load numbers and page lengths of the PR text, a real phone, native app running, watts/METs/climb. Servers stopped, worktrees removed.
Final count of the running app: 30 of 30 sessions saved untouched identical (app30.log, app30b.log).

Started 09:22 UTC. Own worktrees: /home/user/wt/recheck-cardio-editor (detached 77004a8c, dist copied from the builder's 09:15 build = same source), /home/user/wt/recheck-cardio-merge (throwaway merge into preview ef221c91). Files: /tmp/relay-review/recheck-cardio-editor/.

## Findings (as found)
- **Conflicts:** open-refs.txt (67) all merge clean, #741, #742, #744, #745 included. NOT in that file but open: **#737 menus-look-alike** (import line in WorkoutLoggerScreen.tsx:117) and **#738 quicker-live-workout** (release note line). Both conflict with this head.
- Native: only `cardioSessionsOf` of cardioWorkout.ts is reached (homePendingWorkouts < finishedPreviews); unchanged in the delta. cardioEditor.ts / unreadableTime.ts are not imported by mobile/.
- Shared module, untouched save: 1,502 cardio sessions (1,125 of /tmp/relay-sample, 377 of /tmp/relay-heavy) through savedWorkoutMovements → checkWorkoutFinish → finishedWorkoutInput: 0 differences; every time reads back from its text (also 0..200,000 s, all).
- Live, by touch, 360 and 390 px: Finish (bottom and header), tick, exercise tick are held with the message seen; corrected / emptied / exercise removed → finishes; folded card opens; after Home and back the text and message are still there; after a reload the old time is back, the text is gone.
- **Suspect (live, auto-save):** a refused text in a set that only shows last time's SUGGESTED time clears `fromPrevious`, so the "Unfinished workout → Save workout" / auto-save then ticks the set with last time's number. Proof running (live.mjs suggest).
- **PROVEN (live, auto-save), should-fix:** Running, set only SUGGESTED from last time (45 min, faint, not ticked). Type `1:60:00`, leave the field: refused, 45 stays - but the first digit already cleared `fromPrevious`. Hours later "Unfinished workout → Save workout" (and the server's auto-save, same function) stores the set as DONE with 45 min. Without typing it is stored as not done. Script: live.mjs suggest; code: CardioSetFields.tsx:56 (`onSecondsChange(before)`), workoutAutoSave.ts:25 and :28.
- Back out of a saved session's editor with only a refused time in it: closes without the "Discard changes?" question that every other change gets (WorkoutLoggerScreen.tsx:632-646). Old time stays stored.
- "Add set" (⋮) in the cardio form with a refused time: the rows come up with the old time, text and message gone without a word (and the new set copies the old time).
- 100 digits: field shows `1.6666666666666666e+98:48:48`, Save refuses with "duration must be between 0 and 48 hours", message seen. Cosmetic.
- Throwaway merge into preview ef221c91: 3 textual conflicts (release notes, release.json, one import line), both sides kept: tsc 0, 6 files / 123 tests pass.
- Editor by touch at 390 px (22 texts): form and mixed session all as they should be; the "rows" part of that run edited a left-over workout of mine, repeated separately.
- Rows of a past session, 320 px, 22 texts: all right (texts320.log). Live 360 px, 16 of 18 texts right (two script starts missed, repeated in live360b.log).
- Mutants on AppCardioEditing.test.tsx: without `setLengthFollowsCardio(false)` 1 red, without the scroll 2 red, without the question at Finish/Save 7 red. The tests test.
- Merge into preview: tsc 0; 10 files, 354 tests pass. Native: typecheck 0; 5 files, 96 of 97, the 97th ("Up next keeps its shape") failed once under load and passes alone; the native app doesn't import the changed functions.
- **Conflicts have a cure that I tried:** the import line beside `./CardioSetFields` and the release note line after "Same numbers everywhere": then no conflict with any of the 70 open pull requests, #737 and #738 included.
- PR text "It doesn't look inside fields" is not true: wrap-measure.mjs:414-431 has `field-clip`.
- Failed save (360 px, bottom button): heart rate 300 (twice), 422, 500, no connection, distance 99999: message fully visible every time, page scrolls 390 → 0; the corrected save goes through (fail.log).
- In the running app, saved untouched: 29 of 30 sample sessions identical, the 30th was held up by the server's rate limit (429), repeated below.
- Wrapping at 100 %, 320..440 in steps of 10 (form, rows, mixed; without and with the message): nothing cut, nothing sideways, message inside its card, on two lines at 320 with "1:05:00." alone. Distance room at 320 px: 41 px, as before (51-10 = 41): "21.35"/"10.25" fit, "1234.5" doesn't, before neither.
- **200 % text, live and mixed rows:** "1:05:30" needs 109 px and has 41 (320) / 63 (360) / 74 (390) / 90 (440): reads "1:0" at 320, "1:05:" at 390; even "7:30" is cut at 320-360. The form and the rows of a cardio-only session are readable. Base comparison: base200 below.
- Dark, 100 %, 320..440 on all three screens incl. live, without and with the message: only "1234.5" in the live distance field cut at 320-340 (49 > 41-48); "10.25" and "1:05:30" fit everywhere. Looked at 320/360/390/440 (sheet4, sheet6).
- **200 % against /home/user/relay-base:** there the live row's three fields are 18 px slivers with no room at all (nothing readable, 320-440). So the time was cut there too, completely; A15 is better, no cure owed. An idea I tried: `font-size: min(0.9375rem, 4.8vw)` on the row's time field makes "1:05:30" fit from 360 px at 200 % (not at 320-350).
- Distance at 100 % / 320 px: base room 35 px ("10.25" cut), now 41 px ("10.25" fits, "1234.5" cut at 320-340 as before).
- PR sentence "nothing is saved or ticked until it is corrected, emptied or its set deleted": not true for "Unfinished workout → Save workout"/auto-save (saved with the old time), which only the docs say.

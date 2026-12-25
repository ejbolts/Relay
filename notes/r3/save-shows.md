# E2 After a save, never the old numbers (feature/save-shows-at-once)

Head @@HEAD@@. Parents merged in: #722 (a8f63bca, plus 09cd686b from `unchanged-never-again-fix`) and #727 (2edf3011). Only my own commits are described here, measured against those parents together (tree of `parents.commit`).
Machine-made evidence: /tmp/relay-review/save-shows/ (scripts cases.mjs, more.mjs, normal.mjs, open.mjs, shots.mjs; outputs c-*.txt, n-*.txt, s2-*.txt, back-8422.txt).

## The fault (develop 6b2d36a1, port 8422, answers after 10 s)
| Action | Second by second on the base | My build |
| --- | --- | --- |
| Edit, list slow | right at 0.7 s, old number 4.4 to 29.6 s, loading sign gone at 4 s | right from 0.5 s and stays; sign until the answer |
| Edit, everything slow | old number 4.6 to 24.3 s; the day's popup old until the dashboard answers | right from the start, popup too |
| Delete, list slow | still in the list 0.1 to 29.4 s | gone at 0.1 s and stays |
| Delete, everything slow | calendar until 34.4 s, count until 34.7 s | @@DELALL@@ |
| Finish | "2 workouts" back to 1 from 3.6 to 24.9 s | 2 and stays (that part is #727) |
| Merge two exercises | old name until 11.1 s, in workouts until 26.9 s | gone at 0.1 s everywhere |
| Cardio entry | week strip old for 30 s | right at 0.1 s (#727); edit and delete of an entry are mine |
| Check-in | right at once | same; no fault here |
There is no merge of two workouts in the app. With only #722 and #727: edit, finish and cardio right; a delete still old after 23.6 s, a merged exercise until 25.7 s.

## What changed and why
1. `savedCopyAge.ts` (rule), `lastSave.ts` (time of the last confirmed save, one localStorage line), `api.ts`: each saved copy carries the time its question was asked. `preferServer` does not answer from a copy from before the last save, neither at once nor after 4 s; it does when there is no connection, or after 20 s without an answer.
2. `confirmedSaves.ts`, `useConfirmedSaves.ts` (#727's notes, extended): a deletion and an edit are noted too. App filters the list and the dashboard as read in one place (`useWithConfirmedSaves`), so all screens follow. A refused or lost deletion comes back at once.
3. A deletion is noted while its Undo still shows, because nothing can be written once the page is going.
4. `savedExercise.ts`, `savedCopyChange.ts` (loaded on demand): a renamed or merged exercise goes into the state and the saved copies.
5. `CardioScreen.tsx`: an edited or deleted entry shows at once; the form no longer waits for the re-read.
6. Answers out of order (outside review): #722's guard for the workouts is kept, with my `askedAt`. `writeOffline` now refuses a copy asked for earlier than the one it would replace, so `readSaved` is covered for every saved answer (records, feed, exercises, cardio, goals). The check-ins have the same rule in `bodyMeasurementStore.ts`, also on screen. The collection store already had one. Tests: "keeps the answer that was asked for last", "keeps the later answer when an earlier question is answered last".

## The browser's own Back (page.goBack, each state reached by taps)
| Case | Base | My build |
| --- | --- | --- |
| Back right after a save | leaves the app (Training is history index 0); on return the old length for 6+ s | leaves the app too; on return the new length at once |
| Back while the save is on its way | Training; the save goes on; old, then new after the answer | same |
| Back after a delete, Undo showing | leaves the app, the deletion is sent; on return the workout shows for more than 12 s although the server no longer has it | leaves the app; on return it is gone, 0 of 12 s wrong |
That Back leaves the app from a main tab is `back-one-place`'s subject; I did not touch it.

## Special cases (my build)
@@SPECIAL@@

## Normal line (60 ms) and opening
@@NORMAL@@

## Bytes before Home (Brotli, against the two parents merged)
@@BYTES@@

## Commands
@@COMMANDS@@

## What to attack
- `isNewer` in `writeOffline`: a clock that jumps (a kept copy from the future is replaced; tested).
- `dashboardWithoutDeleted` beside #733's `dashboardWithoutWorkout`: mine starts when the deletion is sent, theirs ends then. After both are in, mine can use theirs.
- The 20 s in `OLDER_COPY_AFTER_MS`; `changesOwnData` (which writes count as a save: compared with all backend write routes).

## Open
- While Undo shows, the calendar still has the workout; #733 changes that. Its `total_cardio_sessions` is not adjusted by my note until the server answers.
- After an edit, Home's week figures (sets, volume, muscles) follow with the server's answer, as before; the loading sign shows until then.
- A deletion whose request never arrived because the app was closed offline: hidden until the server's first answer, then back.
- A lost answer of a delete: shown again with a notice, right after about 75 s, as on the base.
@@OPEN@@

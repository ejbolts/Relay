# Follow-up after the review (second builder), done
Head 2593ee2a on feature/save-shows-at-once, pushed. Commits: 1c391ab5 (F6, F1, F3, F2), 3f38248f (F4), 26daac36 (merge of af6dcb50, F5), 82d8b59f (notes, docs, parity), then two small ones.
**Rule now:** what the server confirms as saved goes into this phone's saved copies (`changesFromSave` in savedCopyChange.ts), and into an answer asked for before the save. Gone: the 20 s wait, lastSave.ts, savedCopyAge.ts, confirmOffline, readWorkoutCopy. Everything below about the age of copies is out of date.
**Numbers (mine / parents a77c64a4), server silent after a weigh-in:** exercise 4.7 / 4.6 s, split 0.2 / 0.2, Home reopened 0.3 / 0.3, finish after reopening 4.9 / 4.8 (types.mjs sets the old mark by hand; my build has no such mark). 10 s answers: goal 14.4 / 14.4, hide 14.5 / 14.7, Skip 16.3 / 14.6 (sample-heavy, busy machine, one run). cnat: new minutes at once and stay / old for 26 s. Goal on 3 s: stays / old again 6.5 to 9.6 s. Check-ins: 0 / 125 wrong of 200 rounds (125 = before the fix).
**Trade-off for the lead:** figures the phone cannot work out (records, exercise charts, week totals, Home's day after a split edit) show the old value on a slow line after 4 s, as on the parents. The reviewed build waited up to 20 s there. Not measured in the browser on the exercise page.
**Not put into copies:** imports and their undo, backup restore, deleting sample data, machine photos, sharing.
**Later than in the reviewed build:** a refresh ends with the copy after 4 s, so another device's change showed after 36 s (was about 20), and a deletion that never reached the server stays hidden until an answer comes within 4 s.
Pictures "after" taken again with the final build. Scripts with a handler for the weekly review popup: the session's scratch folder; the only change to lib.mjs is that handler in guard().
Next step: none open for the builder; a reviewer should look at `changesFromSave` and the trade-off.

# E2 After a save, never the old numbers (feature/save-shows-at-once)

Head 5f6d3db3. Parents merged in: #722 (a8f63bca, plus 09cd686b from `unchanged-never-again-fix`) and #727 (2edf3011). Only my own commits are described here, measured against those parents together (tree of `parents.commit`).
Evidence: /tmp/relay-review/save-shows/ (cases.mjs, more.mjs, normal.mjs, open.mjs, shots.mjs; outputs c-*, n-*, s2-*.txt, back-8422.txt).
## The fault (develop 6b2d36a1, port 8422, answers after 10 s)
| Action | Second by second on the base | My build |
| --- | --- | --- |
| Edit, list slow | right at 0.7 s, old number 4.4 to 29.6 s, loading sign gone at 4 s | right from 0.5 s and stays; sign until the answer |
| Edit, everything slow | old number 4.6 to 24.3 s; the day's popup old until the dashboard answers | right from the start, popup too |
| Delete, list slow | still in the list 0.1 to 29.4 s | gone at 0.1 s and stays |
| Delete, everything slow | calendar until 34.4 s, count until 34.7 s | gone from list, calendar and count at 0.1 s and stays |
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
| Case | Seen |
| --- | --- |
| Undo while the list is slow | back at 0.2 s and stays, also after reopening |
| Refused (409) | back at the answer with the notice, stays, also after reopening |
| Answer lost | back with "Cannot reach the server…"; the truth (deleted) after about 75 s, base 62 to 82 s |
| Closed right after the delete, line slow | hidden at once on reopening, after the answers and without a connection |
| Closed with Undo showing, request never arrives | hidden on reopening; the list has it again after the server's answer (12 s); that the calendar follows is only seen in the test |
| Two saves 1.5 s apart (edit, then a delete elsewhere) | both right for 30 s |
| Another device deletes in between | mine stays away; the other goes when the server answers (about 20 s) |
| No connection | saved copy opens at once, with the deletion in it; Exercises after 0.1 s |
| Server takes the question and never answers | every screen opens within 0.5 s, also after reopening; no endless spinner |
| Signed out | the time of the last save stays in localStorage (a number, nothing else); a second sign-in was not run in the browser |
| Old server without revisions or ETags | edit and delete right for 25 s |

## Normal line (60 ms) and opening
| | Base | Parents | Mine |
| --- | --- | --- | --- |
| Edit | 13 requests, 1,068,212 B | 13, 917,175 B | 13, 917,175 B |
| Delete | 14, 1,032,750 B | 14, 890,871 B | 14, 890,871 B |
| Screen right after (edit / delete) | 0.25 / 0.65 s | 0.38 / 1.0 s | 0.26 / 0.13 s |
| Opened after a save on a 10 s line: Home / Training / Body | 0.7 / 0.2 / 0.1 s | 1.6 / 0.7 / 0.6 s | 1.2 / 0.6 / 0.5 s |
The opening times are one run each on a busy machine (an earlier base run had 1.5 / 0.5 / 0.5 s), so they show no clear difference, not that there is none.

## Bytes before Home (Brotli, against the two parents merged)
App.js +1,518, index.js +643: 2.2 KB more (1.0 % of 223.8 KB). About 0.6 KB of it is `heatmapWithoutWorkouts`, which #733 brings into the start-up script too. `savedCopyChange.js` (385 B) loads only when an exercise is renamed or merged. It can become smaller only by leaving out the calendar part (delete about 0.9 KB, edit about 0.4 KB).

## Commands
- `npx tsc -b` 0; `npm run build` 0; eslint and prettier on the changed files clean (PARITY.md has the warning it had).
- vitest, 17 related files: 246 passed. The four files with new tests six times in a row: 53 passed each.
- Native app: typecheck 0 and 28 Jest tests passed on an earlier commit; no file changed since is imported there except two `export` words in `pendingWorkoutPreview.ts`.
- `merge-order.py --only none --pairs`: no pair with this branch, 71 open pull requests and the branches without one. Merged with loose-ends-together, back-one-place, less-before-home-2 and editing-cardio: typecheck 0, 163 tests passed, one of them that a deletion counts once with #733's Undo calendar.
- shots.mjs at 360x780, 390x844, 440x956: right, no console errors. Pictures: /tmp/relay-review/media/save-shows/.

## What to attack
- `isNewer` in `writeOffline`: a clock that jumps (a kept copy from the future is replaced; tested).
- `dashboardWithoutDeleted` beside #733's `dashboardWithoutWorkout`: mine starts when the deletion is sent, theirs ends then. After both are in, mine can use theirs.
- The 20 s in `OLDER_COPY_AFTER_MS`; `changesOwnData` (which writes count as a save: compared with all backend write routes).

## Open
- While Undo shows, the calendar still has the workout; #733 changes that. Its `total_cardio_sessions` is not adjusted by my note until the server answers.
- After an edit, Home's week figures (sets, volume, muscles) follow with the server's answer, as before; the loading sign shows until then.
- A deletion whose request never arrived because the app was closed offline: hidden until the server's first answer, then back.
- A lost answer of a delete: shown again with a notice, right after about 75 s, as on the base.
- Pictures: at 360 and 440 the "before" workout is one my 390 run had already changed (2h 30min instead of 59min).
- Not run: the ordinary start, log, discard and finish by hand beyond `cases.mjs finish`; a queue of several waiting workouts in the browser (its tests pass).
- One of three back-saving runs showed a dialog after the second return that I did not read; two later runs had none. Probably an unlock popup.

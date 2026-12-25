# A15 Editing cardio shows cardio: builder's report

Branch `feature/editing-cardio-shows-cardio`, worktree `/home/user/wt/cardio-editor`, stacked on C8 `feature/one-number-one-meaning` (#733), which brings #695, #724, #727.

**Stopped for the usage limit, 25 Dec 03:30 UTC. Work in progress; all code is committed and pushed (`2e6cd4c9`), no known fault in it.** My servers and jobs are stopped.

## Done, and the command that proved it (all in `/tmp/relay-review/cardio-editor/` unless named)
- C8 merged in: its counts stay; the cardio figures replace them only for a session that is all cardio. Typecheck, eslint and prettier clean after the merge; `npm run build` exit 0 (`build.log`).
- Related tests on the merged code: 29 files, 514 passed (`first.sh`, `vitest-merge2.log`). After that only `mobile/PARITY.md` moved.
- No conflict with any of the 60 open pull requests: `merge-order.py --only none --pairs feature/editing-cardio-shows-cardio` (`order2.log`).
- Waiting and refused sessions, watts, METs and climb: `node both.mjs <port>` on mine + #727 + #711. Waiting: no edit button. Refused (422): opens in the live logger with all values, saved after a correction. Untouched, changed and emptied calories leave watts, METs and climb alone.
- Pictures at 360, 390 and 440, before (C8) and after, looked at: `node media.mjs`. No console errors, no sideways scroll; the mixed workout looks the same as before.
- Load against C8: before Home +0.2 kB script, +3 kB styles (+0.4 kB compressed); logger +1.2 kB compressed.

## Only partly proven
- **Saving untouched:** 240 of 1,125 sample sessions and 9 generated ones, no difference, on the build of 24 Dec. Since then the merges of #724 and C8 changed the editor's file, so this counts as a first result only. `edit` and `single` have not run on a finished build.
- **Wrap check at 100 %:** last full run had 3 new entries against #695. "Distance (km)" at 344 px was mine and is fixed; the two screenshot buttons came from another live state and wrap on #695 too, and got less padding. Not run again since.
- **200 % text: not proven.** My first runs were at normal size (my screen reloads the page and lost the setting), the next ones at 400 % (see below). Fields and buttons were made sturdier for it (`cardioEditor.css`), not measured yet.
- Dark and 1440x900: not looked at on this build.

## Next step
1. `bash up.sh 8397 /home/user/wt/cardio-editor; bash up.sh 8396 /home/user/wt/cardio-editor-try` (C8 at `ee040011`, same editor code as #733). Both start with fresh data, so first `node shots.mjs 8396 x 390x844 one` (it adds the five test sessions); `rest.sh` does that on 8397 itself.
2. `nohup bash rest.sh > rest.log &`: dark, 1440, wrap check at 100 and 200 %, save proof (`edit`, `gen`, `bulk`).
3. Fill in `@@PROOF@@` and `@@WRAP@@` in `pr/cardio-editor.md`, look at `wrap200-mine/shots`, stop both servers with `down.sh`, `git worktree remove --force /home/user/wt/cardio-editor-try`.

## For the coordinator
- **The shared wrap tool's `--text 200` draws about 400 % on phones:** `wrap-check.mjs` sets both the root font size and `text-size-adjust` to 200 %, and they multiply. It is also lost when a screen reloads the page. Fixed in my copy only (`tools/wrap-check.mjs`): root size alone, added again on every load. Other builders' 200 % results may need a second look.
- On 24 Dec my picture script reached port 8395, by then another builder's, and added five sample workouts to their private copy; I removed exactly those five. `up.sh` now refuses a used port.

## What can be edited today in a cardio-only session (written down before I changed anything)
- **Per set:** time in minutes, distance, RPE, calories, average heart rate, speed (step rate on a stair climber), incline (only if the name or equipment says treadmill), note, tick, screenshot upload and paste, machine (only with two pinned), order, delete, a new set before, between or after.
- **Per exercise:** note, finish tick, fold, recent history, muscle credits, superset, swap, reorder, remove.
- **Session:** name, date, type, start, end, hours, minutes, workout notes, add exercise, previous and next workout, delete.
- **Not in this editor, before or after:** watts, MET and climb ("Edit metrics" in the exercise's list); the zone (worked out from the heart rate).
- **Never shown but must survive a save:** photos, who it was trained with, reactions, comments, set type, warm-up, failed, target reps, body weight, percentile, partial and assisted reps, rest, pinned machines and settings, superset, created at, session id.

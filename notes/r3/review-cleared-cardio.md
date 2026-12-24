# Review of D6: cleared cardio numbers stay cleared (`feature/cleared-cardio-stays`)

Reviewed: the difference a4978db6..e2b7278a (one helper and one call in `tracker.py`, one test file, one paragraph, one release line).

**Verdict: merge at e2b7278a, after D5 and D7.** No must-fix.

## Before and after (running app, sample-regular, 390x844: a run with 3,000 kcal and 240 bpm, both emptied in the workout)
| | develop | D6 |
| --- | --- | --- |
| Session | 3,000 kcal, 240 bpm, 25 MET | Calories not logged, 6.9 MET |
| Week on Cardio and in the Home data | 3,218 kcal | 218 kcal |
| Week's average heart rate, MET | 194 bpm, 17.5 | 135 bpm, 7.3 |
| Most calories (exercise page) | 3,000 kcal | 522 kcal |

Cardio is right at once after the save, without reloading the page.

## Findings
None of these is caused by D6.
1. **Should-fix, outside this branch: two merged cardio exercises can still bring a number back.** Trail jog (cleared) and Park jog (300 kcal) in one
   workout, then merged: after the next update's rebuild the cleared one has 300 too, so the week says 600. The same on develop. Cause: the sync looks up old
   numbers by exercise, and one exercise is there twice. `feature/merge-stays-editable` cures it: with both merged on trial (no conflicts) the week stays
   300 and D6's 10 tests pass.
2. **Should-fix, own change: the way out is hard to read in the light theme.** The **Cardio metrics** dialog has black fields and pale labels, 2.0:1 on white
   (`.cardio-metric-fields`, `styles.css`, fixed dark colours). The same on develop, and `feature/readable-errors-and-colours` still has it.
3. **Optional: "can't be told apart" is too strong, but leaving old leftovers is right.** Imports since 1.1.0 are recorded (`import_batches`), so in a newer
   workout that wasn't imported, a number over empty sets is almost surely a leftover. Older ones can't be decided, and a wrong guess deletes a real number
   for good. The release line could name the way out: Edit metrics.

## Attacked and fine
- **The way out works in the app:** a session with 3,000 kcal and 240 bpm over empty sets, **Edit metrics**, both emptied, saved: gone from session, week and
  Home data, also after saving the workout again. By test also after the update rebuild and a backup and restore.
- **Cleared or never sent:** an app that leaves the fields out clears nothing; a new app saving blank afterwards doesn't either. Both fields are
  older than `FIELDS_ADDED_IN`, so nothing needs registering.
- **Imports:** clear, export, import again: stays empty, and the own export is recognised as already there. Undo removes workout and session. An imported total stays until cleared on the session (branch's test).
- **Live workout:** a resumed workout, cleared and saved by auto-save: empty everywhere. A refused save (422) changes nothing.
- **Offline:** editing a saved workout without a connection says "Failed to fetch" and stays open; it is not queued, so nothing old can be sent later.
- **Rewards:** no border or badge reads calories, heart rate or zone (minutes, distance and dates only).
- **Sets:** exercise swapped and emptied, one of two sets, not finished, deleted, reordered: the session has what is left.
- **Conflicts:** none with `merge-stays-editable`, `warn-before-reward-loss`, `cardio-without-signal` or `records-assisted-bodyweight`.
- **Tests:** the 10 new ones pass; without the fix 6 fail and 4 (what must stay) pass. `test_cardio_csv`, `test_cardio_energy`, `test_derived_data` pass.

## Wrapping
Cardio and exercise screens, sample-regular, 320, 360, 390 and 440 wide, against develop: nothing new. One old find (a cut-off line in the header of a *strength*
exercise's page) also shows at 390; D6 changes no layout. 3 steps not reached on either side (edit, merge, machine weights).

## Not checked
The native app; the release line inside the app (the builder's build is older than that line; there is no other change in the app's own code).

## Best pictures (`/tmp/relay-review/review-d5d8/d6pics/`, 390x844)
1. `before-4b-calories.png` / `after-4b-calories.png`: the week, 3,218 against 218 kcal. The clearest pair.
2. `before-4-session.png` / `after-4-session.png`: the session and "Most calories".
3. `before-1-editor-full.png`, `after-2-editor-emptied.png`: the numbers in the workout, then emptied.
4. `after-5-leftover-session.png`, `after-9-final-session.png`: an old leftover, then cleared with Edit metrics.

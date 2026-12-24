# Review of D9 "Right records on assisted and bodyweight lifts" (feature/records-assisted-bodyweight, 56bb05c4)

**Verdict: merge after fixes.**

Folder `R` = /tmp/relay-review/review-records/. **Ready backend fixes for 1, 2, 4: `R/fixes-backend.patch`**, attack tests: /home/user/wt/rv-records/backend/tests/test_rv_attack.py (red on 56bb05c4, green with the patch, except the optional one).

## Must-fix
1. **A backup restored on another or rebuilt server loses kept awards** (Hat-trick, First PR), for backups from before and after the change. `former_records:strength` is skipped by a restore, and nobody reads the old records in the archive. v1.4.2 kept them. `test_an_archive_moved_to_another_server_keeps_awards`.
2. **First PR gets an earlier date** (25 Jan became 7 Jan) for an account with only cardio records that never opened its collection: derived_data.py:84 skips accounts without strength records. `test_first_pr_from_cardio_keeps_its_day`.
3. **The exercise page contradicts itself on an assisted lift.** Sessions says "Wed 23 Dec, All time PR, 55 kg x 8": the PR was 20 kg help, 55 kg is the set with the most help. The training card does the same ("Top 55 kg x 8", PR on 20 kg), and the chart rises in green with more help and marks each rise "record". Fix for help lifts: take the set with the least help (`progress_point` in tracker.py, `topWorkingSet`), and turn `markRecords` off (ProgressScreen.tsx:907; mobile ExerciseDetailScreen.tsx:390, 562: suggestion, not tested on Android/iOS). Pictures: `R/shots/sheet3.png`, `sheet1.png`.

## Should-fix
4. **Taking the lift out of an old workout keeps its records for awards** (Hat-trick stays), while deleting the workout takes them away. `test_kept_record_when_its_lift_is_taken_out_of_the_workout`.
5. **Weight suggestions** say "try more help" once all reps are reached, on the screen that now celebrates less help. Give no suggestion on assisted lifts for now. (Code reading.)

## The three places left on purpose
Suggestions: hide before release (5). Friends' ranking (most help first) and volume can follow; name them in the notes.

## Conflict with #709
Leave the `SERVER_MANAGED_SETTINGS = ...` line as on develop and add `SERVER_MANAGED_SETTINGS |= {FORMER_RECORDS_KEY}` a few lines below (in the patch); put the Records bullet after "Exercise names" in the notes and release.json. Then #709 merges cleanly; D9 + patch + #682, #709, warn-before-reward-loss, members-own-day and merge-stays-editable pass the record, archive, impact and derived-data tests. Clean without changes: #682, #683, #684, #696, #705, warn-before-reward-loss, members-own-day, merge-stays-editable.

**Not from D9:** #683 with merge-stays-editable fails `test_scoped_records.py::test_a_workout_is_saved_right_while_another_device_merges_its_exercise[log workout]` (422 instead of 201). #683 alone passes. The second of the two to merge must read the exercise aliases after taking the write lock.

## Fine
- **Upgrade from a real v1.4.2 database:** 50 generated accounts with strength records, half never opened: 0 awards lost, 0 dates moved, nothing taken off; 50 more with the patch: same.
- **First start** killed after 9 and 14 s, or failing at four planned points, then restarted: 0 lost or moved. Two processes at once: one stopped on develop's existing default-exercise race, awards intact.
- **Phone against server:** 440 random histories, 13,815 sets, 1,200 records: the same, except where an accented letter touches "assisted" (optional).
- Body weight corrected later, lift renamed, workout moved, second start, restore on the same server.
- **In the browser** (390x844): 60 kg help no PR, 15 kg help PR, empty push-up PR, once each; pop-up, finish screen and server agree. Develop's web app on the new server: no errors.
- **Time** (timing lane, 17 sample accounts): first start 7.0-8.6 s CPU against 3.9-5.3, once (about 0.2 s per account). Later starts and the heavy account: no visible difference. update.sh waits at least 60 s, so a server with hundreds of accounts needs a longer wait.

## Optional
- `re.ASCII` in ASSISTED_WORD (in the patch).
- Old and new records are added up: 4 of 50 accounts got a Hat-trick or Record Breaker I that neither rule gives.
- "Non-assisted Dip" counts as help. So does an assisted bench press without equipment, which then can't set a record above body weight.
- "Is 60 kg intended?" also asks about help.
- Previous release and forward again without restoring the backup: records from in between aren't kept. The guide restores the backup, so this only affects previews.

## Not tested
Native app on a device; share card, weekly review, export and friends' pages in a browser (code reading only); dark mode; other widths; a server with hundreds of accounts.

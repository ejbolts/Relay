# Review of D9 "Right records on assisted and bodyweight lifts" (feature/records-assisted-bodyweight, 56bb05c4)

**Verdict: merge after fixes.**

Folder `R` = /tmp/relay-review/review-records/. **Ready backend fixes for 1, 2, 4: `R/fixes-backend.patch`**, attack tests: `R/test_rv_attack.py` (red on 56bb05c4, green with the patch, except the optional one).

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

# Second look (24 Dec, 19:55 UTC, head 7aaeb499)

**Verdict: merge.** The six points are fixed, nobody loses a border or badge, and all changed records are right. Finding 1 is not a blocker (develop shows the same line), but fix it before the release.

## My six points
| Point | Now |
| --- | --- |
| 1. Backup on another server | Fixed. My test passes for backups from before and after the update |
| 2. First PR of cardio-only accounts | Fixed, the day stays |
| 3. Exercise page | Fixed: least help is best in the figures, Sessions, chart, list and workout card (`R/shots/sheet4.png`) |
| 4. Lift taken out of a workout | Fixed, same as deleting the workout |
| 5. Suggestions | Fixed on the web; the app's hint is in PARITY.md |
| 6. Conflict with #709 | Fixed, merges cleanly |

## Findings
1. **Should-fix:** the logger still reads help as load. Under the set with 60 kg help it says "0.77x BW" (body 78.3 kg); the saved workout's rule makes that 0.23x. `bodyweightContext` in WorkoutLoggerScreen.tsx:3381 (same call for last time's sets in the logger, HistoryWorkoutCard.tsx:425, for shared workouts, SharedWorkoutDetail.tsx:88, and mobile MovementCard.tsx:499: suggestion, not tested on Android/iOS). Use `loadRatio`, or leave the ratio out on assisted lifts.
2. Optional: Home's "Up next" shows the set with the most help (trainingSummary.ts:337 and 459 call `topWorkingSet` without the load kind).
3. Optional: a hand-made archive without a `personal_records` table now gives a 500 (no training is changed) instead of being accepted. Relay's own backups always have it.
4. Optional: add my `test_a_plain_restore_keeps_nothing` (`R/test_rv_attack2.py`). The branch's own tests still pass when `keep_former_records` runs before the rebuild, which would also keep records today's rule gives, so a later edit couldn't take their awards away.

## Records and awards
- **17 accounts, develop against 7aaeb499, five variants, collection opened before or never:** no border or badge lost, no date moved. As they are: no record changed either.
- **Are the changed records right?** I rewrote each history so that develop's rule must give the new answer (help as body minus help, empty as 0, pounds unrounded). All records equal it: 0 missing, 0 extra, 0 other values. Changed: 248 assisted, 23 empty, 22 mixed, 1 pounds.
- 50 accounts from v1.4.2: 0 lost, 0 moved. Phone against server, 400 new random histories: the same. Heavy account: no visible slowdown.

## Back to the release before and forward again: no fix needed
- The old release doesn't start on the new database: its start runs alembic, which stops at "Can't locate revision 0075_step_rate". So the way back is the backup from before the update. That has no `record_rule_since`, so the next update does everything again: nothing lost or gained.
- Only someone who runs `alembic downgrade` by hand is affected. In my run with 25 accounts that trained on the old release, 4 later lost an award earned in between; 0 with the settings `record_rule_since` and `derived_data_fingerprint` deleted before updating again. One line in the update notes is enough.

## Joint tests (D9 + #716 + #718 + #709 + #714 in one tree)
Passed: 13 server test files (records, derived data, member day with the guard, archive, impact, badges, merges, reads), 122 web tests, tsc. A refused restore leaves the kept records alone. Only #714 conflicts.

**For the PR text, what the person merging must keep:**
> - **With #714** (conflict in `restore_archive`, `account_archive.py`): keep #714's side. Drop this branch's block after `remove_photo_files(...)`, from `db.expire_all()` to `logger.info(...)`. In #714's transaction add `keep_former_records(restoring, user_id, former)` directly **after** `rebuild_personal_records(restoring, user_id)`: with `restoring`, not `db`, and not before the rebuild. `former = archived_records(archive)` stays where the archive is open.
> - **With #716** (no conflict, but its guard test fails): in `derived_data.py` use `member_today()` from `.member_day` instead of `date.today()` and drop the `date` import.
> - **With #709 and #718:** nothing. `SERVER_MANAGED_SETTINGS` must end up with four keys: cache revision, tip state, former buddies, former records (the `|=` line).

## Diff since the first look
No test removed or weakened; nothing unrelated in the 30 files.

## PR text in records-assisted.md
Still true, except: "done before the last fixes" can go (repeated at 7aaeb499, with the same result). Add the merge notes above and finding 1 if it isn't fixed.

## Not tested
Native app on a device, dark mode and other widths in this round, friends' pages.

# Final head (24 Dec, 21:40 UTC, 7c331bc5)

**Verdict: merge**, after #714, #716 and #695, which it contains.
No border or badge is lost and no date moves. The records are the same as at my second look, where they matched the independent calculation.
The logger reads right in kg and pounds, also at 320 px. Raising the help asks only when an award really goes.
Nothing was dropped in the three merges. No fix needed before merging.

**1. Awards and restore**
- 17 accounts, the same five versions of their training, collection opened before or never: 0 lost, 0 dates moved. Every account's records equal those of 7aaeb499.
- Six borders are gained (locked-in, seven-straight, hundred-days, iron-habit, iron-legion, monday-club). They come from the merged branch that allows rest, illness and travel in borders, not from this change: they also appear in "as it is", where no record changed.
- `test_a_plain_restore_keeps_nothing`, a backup without its records, backups moved to another server and #716's `test_every_day_on_the_server_goes_through_here` pass. So do my own attack tests, except going back a release by hand. That one is expected and now described in `docs/TECHNICAL-REFERENCE.md`.

**2. The logger, in the browser**
- 78.3 kg: 60 kg of help reads "Least help 60 kg · 0.23× BW (78.3 kg)", then 20 kg reads 0.74×. Pull-up with 20 kg added stays "Heaviest 20 kg · 0.26× BW".
- Last time's sets: 70 kg of help 0.11×, 62.5 kg 0.20×. The saved workout shows the same ratios and "Top 62.5 kg × 8". Workouts shared with friends I did not open in the browser; they use the same list, and its test passes.
- Toast in pounds: "8 reps with 132.3 lb help · Est. 1RM 0.79× BW · at 353 lb BW".
- 320 px, pounds: the longest text, "Least help 142.5 lb · 0.60× BW (352.7 lb)", takes 237 of 242 px and stays on one line. I measured it by putting that text in the real line; the same line with "353 lb" was logged for real (picture `shots/lb-line-sample-gray-320x568.png`).
- Small, can stay: in kg with two decimals in both numbers ("Least help 62.25 kg · 0.21× BW (78.35 kg)") the line wraps at 320 px, so the first tick moves what is below it by 17 px. "Heaviest" from #695 does the same.

**3. "Raising the help asks first"**
- Right. The phone only asks the server to look; the person sees a question only if the server finds a loss.
- Tested on the server. No question: help raised but still under last time's, help lowered, an extra easy set, help on that extra set changed, and an award that is kept from before the update. Question: one of three lifts raised from 10 to 60 kg, which costs Hat-trick. It names Hat-trick, changes nothing until "Save anyway", then the award goes.
- An earlier session made better, which takes a later record, also asks. If the change leaves the award earned another way, it does not.

**4. Merges**
- Read with `git show --remerge-diff`, and every line that #714, #716 and #695 add was looked up in the result. The only ones missing are lines this change rewrites on purpose. `keep_former_records` runs in #714's own save, directly after the records are rebuilt.
- Web tests of the logger, the edit question, saved and shared workouts, ratios and summaries: 135 passed.
- By mistake I started at least three browser runs with less than 3,000 MB free (1,370 to 2,060 MB). They gave no result I use here.
- For #714, not for this change: `docs/TECHNICAL-REFERENCE.md` line 162 still says a restore works out the records in a second transaction. #714 changed that to one save, and says so further down. The old sentence (from #691) can go.
- PR text: "An independent reviewer went through it twice" and "These numbers are from just before that fix and before the other branches were merged in" are out of date. The award comparison was repeated on this head with the same result.

# Review of D9 "Right records on assisted and bodyweight lifts" (feature/records-assisted-bodyweight, 56bb05c4)

Reviewer worktree: /home/user/wt/rv-records (detached), v1.4.2 for upgrades: /home/user/wt/rv-old142.
Scripts, logs, pictures: /tmp/relay-review/review-records/. Attack tests: /home/user/wt/rv-records/backend/tests/test_rv_attack.py.

**Verdict so far: merge after fixes (review still running)**

_Update 16:12 UTC: exercise page, crash and merge checks running._

## Must-fix
1. **A backup restored on another (or rebuilt) server loses the kept awards**, both for a backup made before the change and one made
   after it. `former_records:strength` is server-managed, so a restore skips it, and nothing reads the old records the archive holds
   (`personal_records`). Hat-trick and First PR are gone after the restore; the release before kept them. AGENTS.md "Earned ... are kept".
   Reproduce: test_an_archive_moved_to_another_server_keeps_awards (2 cases fail). Same server, same ids: fine.
2. **First PR moves to an earlier day** for an account whose only records before the update are cardio ones and who never opened the
   collection: 25 Jan became 7 Jan, because `records_before_present_rule` skips accounts without strength records (derived_data.py:84).
   Fix: record every account's awards. Reproduce: test_first_pr_from_cardio_keeps_its_day.

## Should-fix
3. **Taking the lift out of an old workout keeps its records for awards for good** (three lifts removed: Hat-trick stays, 3 records
   counted), while deleting the workout takes them away. Fix: count a kept (exercise, workout) only while that workout still has a
   completed set of it (`movement_rows` has both ids). Reproduce: test_kept_record_when_its_lift_is_taken_out_of_the_workout.
4. **Back to the release before and forward again loses what was earned in between**: `record_rule_since` stays, so the second update
   keeps nothing. Fix: store the fingerprint of the last start with the present rule and compare. test_back_to_the_release_before_...

## Fine
- **Phone against server, random histories:** 440 histories, 13,815 sets, 1,200 records, 20 names x 16 equipment values,
  pounds typed/imported, empty/0/large weights, changing and missing body weight, warm-ups, drops, failed sets, 31 reps, same-day
  workouts; also with the server's condensed baselines. The two differ only where an accented letter touches "assisted"
  ("Assistede-acute", "E-acute-assisted"): see optional. Reproduce: fuzz/gen.py, fuzz/check.ts.
- **Upgrade from a real v1.4.2 database** (upgrade/build_old.py on v1.4.2's code, alembic upgrade, run_new.py on the branch):
  50 accounts, half never opened the collection: 0 lost, 0 dates moved, 0 source workouts changed, nothing taken off.
- Kept through: later body weight corrections, renaming the lift, moving the workout to another day, second start, restore on the same server.

## Optional
- Python's `\b` is Unicode, JavaScript's ASCII: add `re.ASCII` to ASSISTED_WORD (relative_strength.py).
- Old and new records are added up: 4 of 50 generated accounts got a Hat-trick or Record Breaker I that neither rule alone gives.
- "Non-assisted Dip" and "Un-assisted Dip" count as help on both sides ("Unassisted" does not).

## Not tested

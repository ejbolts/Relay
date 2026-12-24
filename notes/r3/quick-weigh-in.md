# D15. A weigh-in on a training day holds nobody up

**After the review (24 Dec, 22:24 UTC), ff3ab8a0:** `save_body_measurement` takes the lock after the early return for an unchanged weigh-in and reads the day's row again. New test for three cases (first weigh-in twice, changed weight, deleted), all red before and green after. Other member's wait measured again, 5 rounds, old and new in turn: 540 to 113 ms (last training day), 540 to 7 (morning after). Where the text below says this is "not fixed", it is out of date.

Branch `feature/quick-weigh-in`, worktree `/home/user/wt/quick-weigh-in`, stacked on #683 (`feature/narrow-record-rebuilds` ae08719a). Pushed. No migration, no PR opened.

**Done:** everything below. **Left:** review; then CI. **Next:** `git -C /home/user/wt/quick-weigh-in diff origin/feature/narrow-record-rebuilds`.

## What changed
- `backend/app/training_metrics.py`
  - `exercises_using_weigh_in` (new, replaces `bodyweight_reach`): every exercise trained from the weigh-in's day until the next weigh-in. No filter on the kind of lift, so it does not depend on the rules D9 changes, only on `BodyweightHistory.on` reading the weight of the set's own day.
  - `refresh_records_after_weigh_in` replays only those, over their whole history, and compares their stored records from that day on. `refresh_personal_records` now requires the exercises and the first day.
  - Before, the span began after the *previous* weigh-in and every exercise was replayed. Days before the weigh-in cannot change, so the usual morning-after weigh-in now works out nothing.
  - Read after the flush, so inside the write lock: another device cannot merge an exercise away in between. No `lock_before_reading` needed (tested).
- Weigh-in CSV, archive restore, workout imports: still a full rebuild.
- `backend/tests/test_weigh_in_records.py` new; `test_scoped_records.py`: `RandomAccount` takes a name, so two can share a seed.
- `frontend/release.json`, `docs/RELEASE-NOTES.md`: #683's line about cardio saves now names weigh-ins too.

## Evidence
Every comparison is of stored records with a full rebuild, and of borders and badges with their days, what is worn and pinned, and the whole collection answer.

| | Weigh-ins | Records moved | Awards moved | Different |
| --- | --- | --- | --- | --- |
| Generated histories, this branch (seeds 100-124) | 400 | 189 | 22 | 0 |
| Generated histories, merged with D9 90a13f0a (seeds 0-5, 200-219) | 416 | 201 | 20 | 0 |
| 17 sample accounts, this branch | 425 | 217 | 17 | 0 |
| 17 sample accounts, merged with D9 | 425 | 217 | 20 | 0 |

- Generated: the same history and weigh-ins on two accounts, one of which always rebuilds in full. Kinds: on a training day, any day, before the first and after the last workout, twice on a day, changed, deleted, imported (CSV). Assisted, bodyweight, machine and barbell lifts, cardio, own body weight on sets, kg and lb.
- Broken on purpose (`mutations.json`, `mutate.log`): 10 of 10 fail a test, among them "bodyweight and assisted lifts only", "only the day itself", "one exercise forgotten", "the next weigh-in ignored".
- Related tests: `test_performance_optimizations`, `test_personal_records`, `test_body_measurements`, `test_profile_borders`, `test_scoped_records`, `test_weigh_in_records`, `test_conditional_dashboard`, `test_read_cache`, `test_training_revision`, `test_profile_badges`, `test_derived_data` pass on the branch; `test_record_rule`, `test_weigh_in_records`, `test_personal_records`, `test_body_measurements`, `test_scoped_records` pass on the merge with D9 (`rel1.log`, `rel2.log`, `rel-d9.log`). The merge worktree is removed; `git merge origin/feature/records-assisted-bodyweight` has no conflict.
- `ruff check`, `ruff format --check`, Prettier on the release files, four release Vitest files (28 tests): pass.
- No conflict with any of the open PRs, D9 or D14 that #683 does not already have (`git merge-tree`, 46 branches).

## Timings (`held.py`, timing lane, servers taking turns, load 50-64)
Another member's save, started 20 ms after the weigh-in of `sample-heavy`, ms, median (range):

| | #683 | this branch | #683, wears a border | this branch, wears a border |
| --- | --- | --- | --- | --- |
| last training day | 444 (435-543) | 87 (85-236) | 736 (639-748) | 443 (339-543) |
| deleting it | 446 (436-636) | 90 (84-232) | 644 (637-1043) | 437 (336-542) |
| the morning after | 445 (436-538) | 5 (4-6) | 740 (638-944) | 199 (192-441) |
| a month ago | 343 (339-537) | 435 (336-537) | 737 (637-838) | 641 (636-848) |
| 1.5 years ago | 438 (340-554) | 142 (134-242) | 737 (640-840) | 436 (338-447) |

9 rounds, 7 with a border. Alone the save takes 6-7 ms. "A month ago" does not gain: 15 of the account's exercises, 83% of all sets, were trained before the next weigh-in. An earlier run gave 438 and 340 there, so the difference is noise.

## What a reviewer should attack
- A body weight used for records from anywhere but the set's own day (then the span is wrong).
- Two workouts of one moment, whose order could depend on the query; a weigh-in on a day with cardio only.
- The claim that the awards part is unchanged.

## Known gaps
- **Border wearers still hold others up for 200-300 ms**: `reconcile_profile_awards` reads the whole history inside the lock after every weigh-in and workout save. Not part of D15; it is now the larger share.
- On `develop` too, not fixed: two devices saving the *first* weigh-in of the same day in the same instant: the second gets a 500 (unique day), nothing is stored wrongly, and the device's queue sends it again. `lock_before_reading` at the top of `save_body_measurement` would fix it.
- Not tried on a phone or a small server.

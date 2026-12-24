# Review of D15 "A weigh-in on a training day holds nobody up" (24 Dec, 21:51 to 22:20 UTC)

`feature/quick-weigh-in` 3c8b82ce. Read alone; everything was run on a trial merge with #720 (7c331bc5), not pushed. The merge has no conflict.

**Verdict: merge after one small fix** (section 2). The records part is right: 5,674 random weigh-ins, no difference.

## 1. Can a record go wrong?
No case found. The span is right by reading: a record gets body weight only from `BodyweightHistory.on`, which gives the set's own weight or else the last weigh-in up to that day. So a weigh-in reaches from its day to the day before the next one. Cardio records read no body weight. Nothing before that day can change. The server stores one weigh-in per date, without a time, so time zones and #716's member day play no part in the records.

My own random runs, on the merge with #720, each step compared with working out everything:

| | Accounts | Steps | Moved records | Different |
| --- | --- | --- | --- | --- |
| Records | 121 | 3,630, of them 2,353 weigh-ins | 1,119 of the weigh-ins | 0 |
| Records, borders, badges, their dates and the collection, against a twin that always works out everything | 34 | 1,020, of them 674 weigh-ins | 331 of the weigh-ins; 35 steps moved awards | 0 |
| The 17 sample accounts, assisted, mixed and pounds versions | 17 | 2,296 weigh-ins | 1,155 | 0 |
| The same with no weigh-in at the start, and all deleted now and then | 17 | 351 weigh-ins | 340 | 0 |

- **Steps:** three weigh-ins on a day, the day before and after training, future, a year ahead, 2019, moved to another day, first, last or all deleted, the same sent again, only a note changed, CSV import. In between: workouts saved, edited and deleted, cardio, a lift renamed to or from "Assisted", other equipment, hidden, merged, kg to lb, and the phone's own date a day off (#716).
- **Lifts:** bodyweight, assisted (also on a barbell and without equipment), machines with converted weights, cardio, sets with their own body weight, the same lift twice in a workout.
- **The comparison works:** with the span one day too short it reports 36 of 81 as different.
- **Two workouts saved at the same moment:** the short and the full way read them in the same order (same index in SQLite, also after ANALYZE).
- **Four devices at once** (weigh-ins, deletes, workouts, 3 seeds): records right afterwards.
- 96 related tests pass on the merge, #720's and #716's among them.

**#720's rules stay right:** its full rebuild was checked against an independent calculation in my earlier review, and the short way gives the same rows here, also when a rename turns a lift into an assisted one. Kept old records are not touched by a weigh-in.

## 2. Two devices at the same instant
On `develop` too. Another device saves right before this one's first write (`race.log`, `race2.log`):

| | Now | With the fix |
| --- | --- | --- |
| Both save the first weigh-in of a day | second gets a 500, sent again later | 200, the later one counts |
| One changes a weigh-in the other just deleted | 500 | 200 |
| One adds a note while the other changes the weight | 200, but **the weight this device sent is dropped without a word** | 200, saved as sent |
| Four devices, first weigh-in of a day, 6 days | 15 of 24 get a 500 | 24 of 24 saved |

**A fix belongs in this change**, in `save_body_measurement` only. It is small, `lock_before_reading` is already in this branch through #683, and no other open PR touches that function. Not at the very top: a repeated save should stay free, as `docs/TECHNICAL-REFERENCE.md` promises. So after the early return:

```python
    day = select(BodyMeasurement).where(...)           # as now
    measurement = db.scalar(day)
    if measurement and <same values>: return measurement   # as now
    # Another device may be saving this day's check-in: wait for it, then read what it left.
    lock_before_reading(db)
    measurement = db.scalar(day.execution_options(populate_existing=True))
```

`populate_existing` is needed, or SQLAlchemy keeps the values it read first. Tested in this order: a repeat is still answered at once while somebody else holds the lock (0.08 s). With the fix in place, the body measurement, weigh-in, training revision and read cache tests pass; `test_auth.py`, which I added to that run, was still going without a failure when I stopped. Tests to add, with `another_device_saves_first`: the first weigh-in of a day, and a note beside a changed weight. The docstring of `lock_before_reading` speaks only of records and needs a few more words. Deleting needs no change.

## 3. Small
- PR text, "Not fixed here": goes if the fix is added. If it stays, "Nothing is damaged" is not quite true because of the dropped weight in the table above.
- "A month ago" gains nothing, as the PR says. I made no timings of my own.

## Not checked
- No browser and no phone (server only). The builder's timings were not repeated.

Logs and scripts: `/tmp/relay-review/review-weigh/` (`rnd.sh`, `accounts.py`, `none.py`, `mutant.py`, `test_rv_*.py`).

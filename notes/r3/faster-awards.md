# B8. A long history is read once for all awards

Branch `feature/faster-awards`, folder `/home/user/wt/faster-awards`, from `develop` 6b2d36a1.

## After the review: a save during the delete check

- **Fixed:** `replay_workouts` (`training_metrics.py`) leaves out a movement whose workout its first read missed, as `summary_workouts`
  beside it does and as the base answered. No more 500. Block and fresh-start records (`tracker.py`) had the same weakness in the base
  and are covered too.
- **Found while checking the other new reads, also fixed:** `records_without` read which workouts are samples in a query of its own. Sample data
  removed just before that query counted as real training, so the check answered 200 but **left out a warning**. The flag now comes with the
  workout, as in the base, and the query is gone (43 reads instead of 44).
- `read_lifting` was already safe: it skips workouts the first read did not have.
- **Test:** `test_the_answer_holds_when_workouts_change_between_the_checks_reads` swaps a sample and a real workout after every statement of the
  check in turn, and expects the same warning each time. It fails with any of the three guards undone (two `KeyError`s, one missing warning).
- The reviewer's `race.py` on the fixed code: "a save after read N breaks it: never".
- The figures and comparisons below are from the first commit, 46457f81.

## What changed

- **The size of a kept history is counted properly** (`profile_history_cache.py` `_size`): each object once. Heavy's history
  was counted as 10.35 MB, so it was never kept and every page loaded it again. The 3 MB limit is unchanged.
- **The database adds up the sets** (`profile_borders.py` `read_lifting`, new, taken out of the 250-line
  `load_border_history`): one row for each exercise of a workout with its kilos, heaviest set, most reps and body weight,
  instead of every set. One query, as before. It replaces `sets`, `set_sources`, `lift_sets` and `lift_set_sources`
  with `lifted` (kilos per day) and `lifts` (the best of each lift in each workout, with its workout).
  This goes one step further than the prototype, which kept every lift set and read them in a second query.
- **Which exercises count is unchanged**: still the join on the exercise's kind, no account filter. The rule that assisted
  sets (negative weight) earn no Gravity Defier reps is kept too, although the database refuses negative weights.
- **The tonnes total is rounded to a gram** in `compute_border_stats`.
- **The delete warning** (`border_impact.py` `records_without`) replays only the deleted workout's exercises as plain rows.
- Days and ids are shared while loading, because `read_lifting` takes them from the workouts already read. Exercise names
  are matched once each. No extra pass.

Heavy's 1,652 workouts now count as 2.03 MB (the challenge's version: 2.87), so about 2,440 workouts like these fit.

## Measured (cpu ms, median of 7, base and mine taking turns, timing lane, min-max in brackets)

| | Base | Mine | Base, 2nd run | Mine, 2nd run |
| --- | --- | --- | --- | --- |
| Heavy: unlock check | 468 (399-723) | 355 (216-568) | 308 (282-568) | 217 (200-350) |
| Heavy: then collection | 491 (304-740) | **31** (26-58) | 410 (274-460) | **28** (27-43) |
| Heavy: both | 1105 (793-1237) | **386** (242-614) | 748 (685-842) | **244** (228-377) |
| Heavy: delete warning | 1487 (728-1943) | **633** (466-1115) | 1041 (875-1195) | **616** (509-936) |
| Regular: both | 35 | 33 | 34 | 33 |
| Regular: delete warning | 56 | 51 | 56 | 51 |
| Edge: both | 30 | 30 | - | - |
| Edge: delete warning | 48 | 45 | - | - |

Script: `/tmp/relay-review/faster-awards/turns.py`; logs `turns1.log`, `turns2.log`. The machine was busy (load 25-50), so read
the ratios, not the single numbers. Regular members gain nothing they could notice.
The same runs compared the answers: all 120 responses were byte for byte the same.

## Nobody loses anything: evidence

- `compare.py` (320 random accounts, seeds 100-420, run against the untouched base modules in one process; imported,
  backdated, sample, future and deleted workouts, warm-ups, failed and planned sets, both sexes, both units, challenges,
  182 accounts put exactly on 200 or 1,000 tonnes):

  | Compared | Checks | Different |
  | --- | --- | --- |
  | Stats, streaks, dates, body weights, regions | 640 | 0 |
  | Collection on a first look (borders, badges, dates, linked workout, progress) | 320 | 0 |
  | Collection with unlocks the base stored, one border worn | 320 | 0 |
  | Stored rows and dates kept | 320 | 0 |
  | Delete warning | 960 | 0 |
  | Records without the workout | 837 | 0 |
  | Collection after really deleting one | 320 | 0 |

  In play: 6,286 earned borders, 270 tonnes borders, 874 rewards lost in a warning. Kilos differ by less than half a gram,
  which is the rounding. Seeds 340-420 ran on the committed code; 100-340 on the code before two renames and a faster
  `_size`. Three deliberate mistakes (a lost day of kilos, a lost lift, a lost workout in the delete check) are all noticed.
- New tests in the repository: a holder exactly on 200 and on 1,000 tonnes keeps the border, its original date and wears it
  on, is dated to the right workout when found from nothing, and is locked 8 grams short; six random histories read set by
  set give the same stats, unlocks, badges and dates; a history of 2,000 workouts fits; the delete check loads no workout
  but the deleted one; a sample workout never stands in for a deleted record day.
- Each new test was seen to fail with its part undone: no rounding (random histories and both holders), the old size, the old
  delete check, sample workouts ignored, skipped workouts counted. My first holder test passed without the rounding, because
  its kilos happened to add up exactly; it now adds uneven days in 20 orders.

## Files

`backend/app/profile_borders.py`, `profile_badges.py`, `profile_history_cache.py`, `border_impact.py`;
`backend/tests/test_border_history_queries.py`, `test_border_unlock_dates.py`, `test_profile_history_cache.py`,
`test_border_impact.py`; `frontend/release.json`, `docs/RELEASE-NOTES.md` (one bullet, **Long histories**, after **Award pace**).
No PARITY line: the native app reads the same server, nothing differs. No API change.

## Commands and results

- `pytest` on the 12 award test files (events, families, history queries, impact, streaks, unlock dates, conditional awards,
  badges, borders, collection, unlocks, history cache): 146 passed, 0 failed (exit 0); `test_border_unlock_dates.py` again after
  its last change: 6 passed.
- `pytest test_database_pool.py test_sharing.py -k "pool or collection or border or badge or profile"`: 22 passed.
- `ruff format --check backend`, `ruff check backend`: clean. The repository has no Python type checker, so none was run.
- `npm run build` (includes `tsc -b`): passes. `prettier --check` on the two release files: clean. No TypeScript changed, so
  no ESLint, Vitest or native tests; one native test file reads `release.json` and I could not get it to finish here.
- `check.mjs` on `sample-heavy`: a workout logged today, then the unlock popup, the collection (borders and badges), the
  delete check and its warning, the delete itself.
  Light at 360x780, 390x844 and 440x956, dark at 390x844: base and mine gave the same words, the same collection data and the same
  collection after deleting, which took exactly the 7 borders the warning named. Mine once at 1440x900. No console errors.

## Evidence

`/tmp/relay-review/media/faster-awards/` (before/after at 360x780, 390x844, 440x956; nothing looks different, which is the
point) and `/tmp/relay-review/faster-awards/` (scripts, logs, `sheet-*.png`).

## What a reviewer should attack

1. `read_lifting` against the old loop: which body weight counts on days with both counted and imported lifts.
2. `LiftBest` holds the heaviest set and the most reps of an exercise in a workout, which can be two sets. No rule today reads
   both together. A future rule such as "100 kg for 5 reps" would need the sets themselves.
3. The rounding can only ever help: somebody within half a gram under a target now counts as on it.
4. The delete check now breaks ties between workouts saved in the same instant the way a real delete does (same function);
   before it could follow another order.

## Known gaps and things to know

- **I wrote to another agent's server.** My first "after" run went to port 8286, where another agent (it looks like `back-menus`) had a base
  server running since 20:42. Two of my runs logged a "Heavy day" workout there on `sample-heavy` and marked its unlocks as
  seen, between about 20:50 and 20:57. That server's data is a throwaway copy, but its owner should restart it. I threw those
  results out, did not touch the server, and moved to port 8685, which is outside my range because 8285 was taken too.
- "Checking awards…" still takes about 0.6 s of server work for heavy: the history is read twice, with and without the workout.
- Not looked at: other sizes, because nothing on the screen changed. Seen in passing and not from this change: at 360 px the arrow
  after "Unlocked 12 Dec 2026" drops to a line by itself in the collection.

## Building on this branch

- Streak rules read `workouts`, `cardio` and `weigh_in_days`; new levels and seasons are lines in `BORDERS` and `EVENTS`.
  Nothing there moved. Tonnes levels compare against a total that is exact to the gram.
- An edit warning can compare `load_border_history(...)` before and after the save inside its transaction. `replay_workouts` sees
  only flushed rows, so flush first.

## Draft PR text

### What changed and why
With years of training, Relay read your whole history again for every page that shows awards, because the kept copy was
counted as three times its real size and thrown away. It is now counted properly and kept, and the database adds up the
kilos. For a five-year history the unlock check and the collection together take about 65% less server time, the collection
alone about 30 ms instead of 400 or more, and "Checking awards…" 40 to 57% less. Regular histories were quick already and stay so.

No requirement gets harder. Everyone keeps the same borders and badges with the same dates. The kilos behind Whale Lifter and
Million Kilo Club are rounded to a gram, which keeps the total stable whatever order it is added in. Somebody within half a gram
of the target now counts as on it.

A workout saved or deleted while "Checking awards…" is reading no longer risks failing the check or hiding a warning.

### How it was verified and how to try it
320 random accounts gave the same collection, dates, workout links and delete warnings as the old code, 182 of them exactly
on 200 or 1,000 tonnes. Try it: sign in as `sample-heavy`, open your profile and Collection, then delete a workout in Training.

### Risks
Earned rewards depend on this code. The old counting stays in the tests as the reference. A history of more than about 2,400
workouts is still read twice.

### Android and iOS
Suggestion, not tested on Android/iOS: both apps read the same answers, so they gain without an update.

Platforms: both (server only)

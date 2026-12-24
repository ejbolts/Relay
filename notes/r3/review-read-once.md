# D13 exercise list reads the charted weeks only (7508f299) - independent review, started 22:15 UTC
Read so far (code only, nothing run): the statement copies is_working_set / is_pr_eligible well; set_type, failed, warmup, created_at are NOT NULL columns, so no NULL gap there. To prove or drop:
- a) weight so small that the estimate rounds, factor of a normalised machine = 0; b) order when two workouts share date AND created_at (imports); c) IN (...) of assisted lifts and SQLite's variable limit; d) old answer had no ORDER BY, so "same order" depends on the old plan.
Own scripts in /tmp/relay-review/review-read-once/: gen.py (60 random accounts a seed), ask.py (answers per account x 6 different "today" x every block), cmp.py, run.sh ("bash run.sh 1 2 3" -> run.log). Worktrees rv-read-new (7508f299), rv-read-old (#720). Negative weights can't exist (CHECK constraint).
RESULT 1 (22:20 UTC): seeds 1-3, 180 random accounts, 3,744 answers, 10,522 lifts, blocks starting on and beside the 56-day edge, 6 different todays: every VALUE equal to #720. The ORDER of the lifts differs in 206 answers (run.log). To classify: I think only accounts whose workouts share date and created_at (as after an import); see next line.
RESULT 2: all 24 accounts with another order have ONE created_at for all workouts (forced by my generator); no account with distinct times differs. Within such a tie Home's Exercise spotlight could name another lift than before.
STOPPED 22:21 UTC. Nothing of mine is running; worktrees rv-read-new and rv-read-old are kept for the next part.
LEFT: (1) can workouts really share a created_at (imports, sample seed)? on the sample accounts the builder found 0 order changes; (2) more seeds, two time zones through the API, merged/archived exercises, rename of a lift to/from "Assisted", delete/edit, Train together; (3) thousands of assisted lifts against SQLite's variable limit; (4) query plan and indexes on sample-heavy; (5) times on the timing lane for heavy/regular/small; (6) mutations: do the new tests fail on the 56-day edge and the first_trained order; (7) diff rules (release bullet, docs).
No verdict yet.

# Part 2 (from 23:24 UTC, head 00864e8c; since 7508f299 only one import line in tracker.py)
- ORDER, who uses it: only `spotlightSummary` (frontend/src/homeInsights.ts L77, web and native Home) takes the first of equal lifts (same session_count AND same last_date). Every other reader looks lifts up by id. Last session, best set, up next, history baselines and records don't read this list at all.
- ORDER, can it differ: needs two workouts on the SAME date with the SAME created_at (first_trained = date + created_at + place in workout). created_at is utc_now per object (models.py L95), never set by CSV import, app import or save; sample data: 0 ties. Backup restore copies the stored time (checking). 
- SQLite 3.45.1 here: variable limit 250,000 (only assisted lifts use variables, one each).
RESULT 3: after later changes to my accounts (lifts renamed to and from "Assisted", kind switched, merged, workouts deleted, moved to day 0/55/56/57/112/300, all sets unticked), distinct created_at: seeds 11-13, values AND order equal in every answer (run2.log). Only the member's day matters for time zones; six todays covered it at function level.
RESULT 4: plan on sample-heavy (no sqlite_stat1 there): every step is an index SEARCH, no scan of a table; 15 variables. No missing index.
RESULT 5: my times on the timing lane (load 3, 21 readings each, median / lowest, processor ms): heavy 442/312 -> 73/59; casey (4,207 sets) 54/35 -> 23/19; regular (733) 10.7/6.6 -> 11.6/7.6; edge (438) 7.0/5.1 -> 9.7/8.1; no workouts 1.3/1.1 -> 4.0/3.3. Same plan and times after ANALYZE.
RESULT 6: 5,000 workouts saved in one request got 5,000 different created_at, so a tie needs equal microseconds. Restore copies the stored times. So the order question is settled: no change needed.
RESULT 7, mutations (mut.sh, unchanged code 9 passed): "-55 days" is caught. NOT caught: 31 reps counted as an estimate; a missed rep exactly at its target not counted; place in the workout not padded (10 before 2). So the PR's line "the random histories check that they agree" is not true for those edges.
RESULT 8, rows on sample-heavy: old 27,761 sets + 629 check-ins; new 632 sets + 100 lifts + 629 check-ins = 1,361. The PR says "only the sets of the eight weeks ... That is 1,470 rows": that number is the whole answer after a save, less than half of it are sets.
RESULT 9: with "31 reps" my accounts' answers differ in 23 of 1,152 (seed 11), so it is a real fault class that the new tests would let through. Proposed test (5 cases, ruff clean, 14 of 14 pass on 00864e8c, catches 31 reps, exact target, drop sets, missed reps): /tmp/relay-review/review-read-once/proposed-test.diff

## Verdict: MERGE AFTER SMALL FIXES (00864e8c)
No must-fix: no wrong value found in 7,230 answers of 360 random accounts.
Should-fix
1. backend/tests/test_exercise_list_answers.py: `git apply proposed-test.diff` (appends test_a_later_set_without_an_estimate_does_not_shorten_the_chart).
2. PR text: "That is 1,470 rows" -> "That is 632 of 27,761 sets"; "An account without workouts spends about 2 ms more" -> "Small accounts spend 1 to 3 ms more"; Risks, last sentence -> "A test for each kind of set checks that they agree."
Optional: no order_by change. If a tie on equal microseconds should be settled anyway, put TrainingWorkout.id between created_at and the place in first_trained (training_metrics.py L423); not tested.
Not tested: time zones through the API (only the member's day inside the function), Train together, sessions saved during a read, more than 250,000 assisted lifts, Home in the app, the builder's 193 tests, GitHub's checks.

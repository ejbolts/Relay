# D9. Right records on assisted and bodyweight lifts

> **PAUSED 24 Dec, about 12:15 UTC, for the usage limit. Work in progress, not ready for review.** All pushed; no server or test of mine is running.
>
> **Done:** the rule on server and app with shared cases (`recordRuleCases.json`), pounds case, release note, reference, README.
> Passed at f5fbe8c0 or just before (awards still worked out again on each read): test_record_rule, test_personal_records, test_derived_data, test_border_impact, test_border_unlock_dates, test_profile_borders, test_profile_badges, test_workout_app_import, test_conditional_baselines; 3 vitest files (104 tests), tsc, eslint, prettier, `npm run build`, mobile typecheck; test_record_rule also merged with #682, #683, #684.
> **Changed after that, no test run yet (only ruff):** `former_records.py`, `derived_data.py`, `profile_borders.py`, `account_archive.py`, all of the award tests in `test_record_rule.py`. The first start now stores the old records of exercises that come out differently (setting `former_records:strength`) and the award dates. Reason: the earlier way cost 0.8 s per award read for five years of imported pounds.
> Section 3's figures and its "earlier date" sentence were measured with the earlier way. Expected now: no date moves, also for someone who never opened the collection.
>
> **Left, in this order:**
> 1. Run test_record_rule, then the eight server files above again, plus test_account_archive.
> 2. `/tmp/relay-review/records-assisted/run.sh assisted|empty|mixed|pounds`, `cost.py` (needs a small change: `former_records(db, user_id)` now); update section 3 and the text about `former_records.py` in the reference and here.
> 3. Finding tests: `bash /tmp/relay-review/s2/reliable/run.sh /home/user/wt/records-assisted -s test_assisted.py test_blank.py`.
> 4. Vitest `AppWorkoutRecovery.test.tsx`; mobile Jest `setDetails`, `training`, `savedWorkouts` (one wide mobile run under load had failures in 4 files, 4 of them time limits; not looked into further, not compared with base).
> 5. Merge with #682, #683, #684 again and compare results. Conflicts on text only with D8 (`SERVER_MANAGED_SETTINGS`: keep both keys; release notes) and `pages-in-one-piece` (release.json).
> 6. Pictures: `records-assisted/live.mjs <port> <label>` (never run yet), base on 8388, mine on 8387. Then PR text and hand back.

Branch `feature/records-assisted-bodyweight`, worktree `/home/user/wt/records-assisted`, from develop 6b2d36a1.
Sections 1 and 2 were written before the code (24 Dec, 11:10); the pounds case was added on request at 11:25.

## 1. How a weight on an assisted lift is stored and shown today
Relay has no assisted exercise of its own and no "assisted" mark: only the name says it.

| Place | Today |
| --- | --- |
| Logger | The member makes "Assisted Pull-up" and types the help as an ordinary weight (positive kg). Equipment is free text, often empty |
| Import | Strong, Hevy and Strength Level write help as a negative weight. Relay turns -44 into 44 kg under "Assisted <name>", equipment empty (`tracker_csv.py:429`). A minus is refused everywhere else |
| Records | The help is read as weight lifted: 60 kg of help beats 20 kg (server `personal_record_events`, app `workoutPr.ts`) |
| Estimated max | Exercise list, Home's spotlight and the chart work it out from the help: more help, higher line |
| Ranking of friends, head to head | The most help ranks first (`lift_comparison.best_lifts`) |
| "x BW" beside a set | Help divided by body weight |
| Volume, tonnes | Help x reps counts as kilos lifted |
| Suggestions | All reps reached with 20 kg of help: "try 22.5 kg", which is easier (`repProgression.ts`) |
| Gravity Defier, First Pull-up | Right already: only the plain names count, never "Assisted ..." |

An empty weight on a bodyweight lift (pull-ups, dips, push-ups) is stored empty. Borders read it as 0; records skip the set.

## 2. The rule
**On an exercise with the word "assisted" in its name, a set lifts the body weight minus the typed help: less help or more reps can be a record, more help cannot, and without a known body weight or typed help there is none.
On an exercise with Bodyweight as equipment, an empty weight is 0 kg added.**

Added: 185 lb imported (83.915 kg) and 185 lb typed (83.91459 kg) are one weight, so repeating a set is a tie.

- Free weights are the exception to the first sentence: on "Band-assisted Bench Press" with a barbell, the typed weight is the bar and more is better, as now.
- The record keeps its kind ("Relative strength PR", x BW), so older apps show it correctly. Body weight still decides as before (the owner's open question is untouched).

## 3. What changes for accounts that exist
Records are worked out again for everybody at the first start of the new version (`derived_data.py`), so no migration is needed.
**The 17 sample accounts as they are: no record added, removed or changed, no border or badge touched, no date moved.** None has an assisted lift, an empty weight or imported pounds.
So I changed copies of them (`/tmp/relay-review/records-assisted/`, old version first, then the update):

| Account | a. Every pull-up empty | b. Every second pull-up day empty | c. Pull-ups assisted | d. All weights in pounds |
| --- | --- | --- | --- | --- |
| avery | +1 -0 | +0 -0 | +13 -1 | +0 -0 |
| blake | +1 -0 | +1 -1 | +10 -2 | +0 -0 |
| casey | +2 -0 | +1 -2 | +23 -4 | +0 -0 |
| devon | +3 -0 | +1 -1 | +19 -2 | +0 -0 |
| edge | +3 -0 | +2 -0 | +5 -0 | +0 -0 |
| ellis | +1 -0 | +0 -0 | +14 -1 | +0 -0 |
| frankie | +0 -0 | +0 -0 | +7 -1 | +0 -0 |
| gray | +3 -0 | +2 -2 | +15 -1 | +0 -0 |
| harper | +1 -0 | +1 -2 | +17 -1 | +0 -0 |
| heavy | +1 -0 | +0 -0 | +43 -2 | +0 -1 |
| indigo | +1 -0 | +1 -0 | +12 -2 | +0 -0 |
| jules | +1 -0 | +1 -1 | +8 -0 | +0 -0 |
| kit | +1 -0 | +0 -0 | +17 -3 | +0 -0 |
| lennox | +2 -0 | +1 -0 | +15 -2 | +0 -0 |
| regular | +2 -0 | +1 -1 | +8 -0 | +0 -0 |

admin and new have no training. a: the 0 kg typed on pull-ups removed. c: pull-ups renamed "Assisted Pull-up", help falling from 40 to 5 kg over the history, with 15 kg more every fifth day. d: every second day rounded as an import does.
**In all four, for every account: no border and no badge lost, and every date an account already had stayed.** Someone who had never opened the collection can see an earlier date for Record Breaker or Hat-trick, by 1 to 23 days (heavy, Record Breaker III, 136 days in c), because the added records count from their own day.

**Borders and badges.** Records can go as well as come, so awards that count them (Record Breaker, Hat-trick, Old Rival, First PR) could be lost. Holders keep them: for awards only, training saved before the server first ran this version also counts the records it held under the old rule (`former_records.py`; the moment is the server setting `record_rule_since`). It is worked out from the history, so deleting that training still loses the award, with the warning first. Everyone else, and all training from then on, follows the new rule.

## 4. What I left for the owner
Assisted lifts have the same fault where nothing is a record. Changing these changes what people see on screens, so I only list them. My recommendation is the first two.
1. Suggestions after all reps are reached: "try 22.5 kg" of help is easier. It should suggest less (`repProgression.ts`, which #684 is changing now).
2. Friends' ranking and head to head: the most help ranks first. Simplest: leave assisted lifts out.
3. Exercise list, chart, "x BW" and "Heaviest set": a line that should go down goes up. Volume counts help as kilos lifted.

## 5. The pounds case, place by place
| Place | Before | Now |
| --- | --- | --- |
| Records, server and app | Same set again after an import, or the other way round, was a record: about half of weights without a body weight on file, 2 to 3 of 100 with one | A tie. The stored weight is untouched |
| Friends' ranking | No: figures are rounded to 0.1 kg (185 lb x 8 is 106.3 both ways); 1 in 700 differs by 0.1 | Unchanged |
| `topWorkingSet` (`trainingSummary.ts`) | Not a record, but in one session with both kinds, 83.915 x 8 is shown as top set above 83.91459 x 10 | Unchanged, not my file |
| `topSet` (`finishSummary.ts`) | The "same as the last two sessions" hint is missed when one was imported and one typed | Unchanged, not my file |

The last two are one line each with `sameWeightKg()` once #684 is merged. An import in kg that another app already rounded (83.9) cannot be recognised.
Body weights imported in pounds are rounded the same way; that can still tip a tie in rare cases.

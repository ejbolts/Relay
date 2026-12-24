# D9. Right records on assisted and bodyweight lifts

Branch `feature/records-assisted-bodyweight`, worktree `/home/user/wt/records-assisted`, from develop 6b2d36a1.
Sections 1 to 3 were written before the code (24 Dec, 11:10).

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

- Free weights are the exception to the first sentence: on "Band-assisted Bench Press" with a barbell, the typed weight is the bar and more is better, as now.
- The record keeps its kind ("Relative strength PR", x BW), so older apps show it correctly. Body weight still decides as before (the owner's open question is untouched).

## 3. What changes for accounts that exist
Records are worked out again for everybody at the first start of the new version (`derived_data.py`), so no migration is needed. Both halves can remove a record as well as add
one (an empty set of 12 pull-ups now stands above a later typed 0 x 8), so awards that count records (Record Breaker, Hat-trick, Old Rival, First PR) can be touched.

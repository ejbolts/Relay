# D9. Right records on assisted and bodyweight lifts

> **24 Dec, 15:45 UTC: finished and pushed at 56bb05c4, ready for review.** Nothing is left; no server, browser or test of mine is running.
> Built as one change: both halves are safe. What changes screens without being a record is left to the owner (section 4).

Branch `feature/records-assisted-bodyweight`, worktree `/home/user/wt/records-assisted`, from develop 6b2d36a1.
Sections 1 and 2 were written before the code; the pounds case was added on request.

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

admin and new have no training. "+" and "-" are records added and removed. a: the 0 kg typed on pull-ups removed. c: pull-ups renamed "Assisted Pull-up", help falling from 40 to 5 kg over the history, with 15 kg more every fifth day. d: every second day rounded as an import does.
**In all four, for every account: no border and no badge lost, and no date moved, also where the collection had never been opened.**

**Borders and badges.** Records can go as well as come, so awards that count them (Record Breaker, Hat-trick, Old Rival, First PR) could be lost. The first start with the new version therefore does two things before it works out the records again: it stores every account's awards with their days, as opening the collection does, and it keeps the old records of each exercise that comes out differently (setting `former_records:strength` on the account: exercise id, workout ids). Awards count those beside the present records; nothing else shows them. Deleting that training still loses the award, with the warning first. A first start that is cut short does it all again at the next one. Training from then on follows the new rule alone.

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

## 6. Checks (at 56bb05c4)
- Passed: test_record_rule (23 cases), test_derived_data, test_personal_records, test_border_impact, test_border_unlock_dates, test_profile_borders, test_account_archive, test_profile_badges, test_workout_app_import, test_conditional_baselines, test_border_history_queries, and the finding's test_assisted.py and test_blank.py. ruff.
- Web: recordRule, relativeStrength and AppPr tests (104), tsc, eslint, prettier, build (nothing in `frontend/` changed since). AppWorkoutRecovery: 175 of 184 passed, 9 hit the 5 s limit on the busy machine; those 9 passed with a longer limit.
- Mobile: typecheck; setDetails, training and savedWorkouts tests: 96 of 97 passed. "Resume reopens a saved workout, and Finish saves over it with its revision" does not see "Workout complete" within its 5 s here; it fails the same way with develop's rule files, so it is not this change. CI should confirm it.
- Together with #682, #683, #684, #696, C6 and D8 (temporary merge): test_record_rule, test_personal_records, test_border_impact, test_border_history_queries, test_profile_borders, test_profile_badges and test_derived_data pass. The comparison (variants b, c and d) gives exactly the same records, awards and dates as this branch alone when #682, #683, #684 and #696 are merged.
- First start: once 4.6 s more processor time for the 17 sample accounts (0.3 s an account), 6.0 s before. Later starts: no difference (0.4 s). Each read of the history for awards: 1 ms for the kept records (sample-heavy, everything in imported pounds).
- Conflicts: only with D8 (`SERVER_MANAGED_SETTINGS`: keep both keys; release notes) and `pages-in-one-piece` (release.json).

## 7. For the reviewer: what to attack
- The word rule: "assisted" anywhere in the name, except on free weights. "Unassisted Pull-up" is not matched. "Assisted Dip" with a machine as equipment is help.
- An old workout edited after the update: the old record it held still counts for awards while the workout exists. I accepted that.
- Older apps still judge by the old rule while logging; after the save the server's record counts. The baselines they read keep their fields.

## 8. Pictures (`/tmp/relay-review/media/records-assisted/`, 390x844)
- `assisted-60kg-help-before` / `-after` (30 kg of help yesterday): 60 kg was an All time PR; now it isn't.
- `assisted-20kg-help-before` / `-after`: 20 kg was nothing; now it is the All time PR ("8 reps with 20 kg help").
- `assisted-detail-after`: the detail says "78.1 kg body - 20 kg help".

## PR text
**Right records on assisted and bodyweight lifts**

What changed and why
- On assisted lifts, the weight you type is help. Relay read it as weight lifted, so more help was a record and less help never was. Now it is the other way round.
- Pull-ups, dips and push-ups with the weight left empty could never set a record. An empty weight now counts as 0 kg added.
- The same set in pounds, once imported and once typed, counted as a new record. It is now a tie.
- Records are worked out again when the server first starts with this version. Every account keeps its borders and badges, with their dates.

How verified and how to try
- Server and app are checked against the same list of cases.
- Compared on copies of 17 sample accounts, before and after, in four variants: no border or badge lost, no date moved.
- To try: add an exercise called "Assisted Pull-up", save 30 kg x 8, then log 60 kg x 8 (no record) and 20 kg x 8 (record). A body weight must be on file.

Risks
- An assisted lift is recognised by the word "assisted" in its name. With a barbell or dumbbell as equipment, the weight still counts as weight.
- Without a body weight on file, assisted lifts set no record.
- The first start after the update takes a little longer, once.
- Volume, charts and friends' rankings still read help as weight. That is a separate decision.

Android and iOS: Suggestion, not tested on Android/iOS. The rule is in code both apps share.

Platforms: both

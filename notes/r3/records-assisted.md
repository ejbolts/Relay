# D9. Right records on assisted and bodyweight lifts

> **24 Dec, 20:40 UTC: third round done and pushed at 7c331bc5.** PR text: `/tmp/relay-review/pr/records-assisted.md` (it replaces the one at the end of this file).
> **Contains #714, #716 (with #713, #696, #686, #682, #691) and #695.** Merges without a conflict into every one of the 44 open PRs' branches (`git merge-tree`).
> Nothing left. Sections 1 to 8 describe the branch at 7aaeb499 and are still true, apart from the conflicts in section 6.

## 0. Third round (7aaeb499 to 7c331bc5)
- **Logger:** `heaviestLoggedSetKey`, `heaviestSetLine` and `bodyweightContext` take the load kind and use the saved workout's `loadRatio`. Also in last time's sets, shared workouts and the record toast. Tests first, with added weight (unchanged) and pounds. #695 rewrites the same line, so I merged it in: "Least help 20 kg · 0.76x BW (83.3 kg)", one line from 320 wide.
- **#714, #716:** settled as the reviewer describes. `test_a_plain_restore_keeps_nothing` is in and fails when the two lines change places. Four keys are in `SERVER_MANAGED_SETTINGS` once #709 is merged too (three here).
- **Found on the way:** #713's check called more weight safe, so correcting 20 kg of help to 60 kg could have cost a record award without a question. Any other weight on an assisted lift now asks; test first.
- The reviewer's optional points: a backup without a `personal_records` table is restored again. Home's "Up next" follows the rule for planned days (`latestTopSets`), but not yet for a repeated workout: #700 and #703 rewrite that line. After them it is `topWorkingSet(sets, loadKind(movement.exercise))` in `trainingSummary.ts`.
- **Migrations:** this branch has none, so #688's 0076 can come before or after.
- **Not repeated:** the comparison on the 17 accounts (last done by the reviewer at 7aaeb499).
- **Checks:** server tests for records, member day, archive, derived data, border and edit impact, unlock dates, history queries, borders, badges, merges, exercise edits, exercise list, weight mapping and the tracker; 497 web tests in 18 files (App tests of the logger, recovery and editing among them); tsc, eslint, prettier, ruff, build. Mobile typecheck; 404 of 407 tests. The 3 others fail the same way on develop on this machine: two in savedWorkouts.test.tsx, one in swapMachine.test.tsx (its Toast mock lacks `toastShowing`).
- **Browser:** the logger at 390x844, light and dark, before and after; the line stays in one row from 320 to 440. For the longest text in pounds at 320 I gave the row 10 px more and calculated the fit (238 of 242 px), not looked at it.
- Another branch without a PR, `popups-wait-for-home`, conflicts with #716 itself in `UnlockSpotlight.tsx`, not with this change.

Branch `feature/records-assisted-bodyweight`, worktree `/home/user/wt/records-assisted`, from develop 6b2d36a1.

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
a. every pull-up empty: 0 to 3 records more an account, none less. b. every second pull-up day empty: 0 to 2 more, 0 to 2 less. c. pull-ups assisted: 5 to 43 more, 0 to 4 less. d. all weights in pounds: one record less (heavy), else none.
In a, the 0 kg typed on pull-ups removed; in c, pull-ups renamed "Assisted Pull-up", help falling from 40 to 5 kg over the history, with 15 kg more every fifth day; in d, every second day rounded as an import does.
**In all four, for every account: no border and no badge lost, and no date moved, also where the collection had never been opened.**
**Borders and badges.** Records can go as well as come, so awards that count them (Record Breaker, Hat-trick, Old Rival, First PR) could be lost. The first start with the new version therefore does two things before it works out the records again: it stores every account's awards with their days, as opening the collection does, and it keeps the old records of each exercise that comes out differently (setting `former_records:strength` on the account: exercise id, workout ids). Awards count those beside the present records; nothing else shows them. Deleting that training still loses the award, with the warning first. A first start that is cut short does it all again at the next one. Training from then on follows the new rule alone.

## 4. After the review (56bb05c4 to 7aaeb499)
1. **Backup on another server:** the restore reads the archive's records, those kept in it included, and keeps the ones today's rule leaves out. Hat-trick and First PR stay, for backups made before or after the update.
2. **First PR from cardio only:** the first start stores the awards of every account, not only of those with strength records, so the day stays.
3. **Exercise page of an assisted lift:** least help is best everywhere on it: best set, "Least help" (was "Heaviest set"), chart records, change since (green when it falls), Sessions list, load / body weight, and "Top" and x BW on the workout card. Its estimated 1RM is of body weight less help, so its line rises; without a body weight there is none. The exercise list uses the same estimate. Other lifts take the old path unchanged.
4. **One rule for old workouts:** a kept record counts only while its lift is still in that workout, so taking the lift out and deleting the workout do the same.
5. **Suggestions:** assisted lifts show "Target 8-12 reps" without a weight, and planned sets start with last time's help.
6. **Conflicts:** `SERVER_MANAGED_SETTINGS` as on develop, `|=` further below; the Records bullet after "Exercise names". Imports moved to lines other branches leave alone.

Left for later (one line in BACKLOG.md): the friends' ranking and volume still count help as weight.
**The native app** gets the right values and planned sets without a change. Four places still need a line each (in `mobile/PARITY.md`): Top set chart records and the "Heaviest set" label, "Top" and x BW on the workout card, and the logger's "try ..." hint.
Small limits: with machine weights evened out, an assisted lift's estimate is multiplied by the machine's factor (marked with ≈ as before). A typed 0 kg of help is left out of the "Least help" figure, as zeros were before.

## 5. The pounds case, place by place
| Place | Before | Now |
| --- | --- | --- |
| Records, server and app | Same set again after an import, or the other way round, was a record: about half of weights without a body weight on file, 2 to 3 of 100 with one | A tie. The stored weight is untouched |
| Friends' ranking | No: figures are rounded to 0.1 kg (185 lb x 8 is 106.3 both ways); 1 in 700 differs by 0.1 | Unchanged |
| `topWorkingSet` (`trainingSummary.ts`) | Not a record, but in one session with both kinds, 83.915 x 8 is shown as top set above 83.91459 x 10 | Unchanged |
| `topSet` (`finishSummary.ts`) | The "same as the last two sessions" hint is missed when one was imported and one typed | Unchanged, not my file |

The last two are one line each with `sameWeightKg()` once #684 is merged. An import in kg that another app already rounded (83.9) cannot be recognised.
Body weights imported in pounds are rounded the same way; that can still tip a tie in rare cases.

## 6. Checks
**This round (7aaeb499):** 
- Server, passed: test_record_rule (with 6 new test functions), test_account_archive, test_derived_data, test_personal_records, test_border_impact, test_border_unlock_dates, test_border_history_queries, test_profile_borders, test_profile_badges, test_exercise_library, test_weight_mapping, test_set_machines, test_conditional_opening_reads, test_extra_reps, test_training_blocks. ruff. Not run: test_tracker, test_exercise_edit, test_exercise_merge.
- The reviewer's test_rv_attack.py: all pass but `test_back_to_the_release_before_and_forward_again` (going back to the old release and forward again), which was not among the points to fix.
- Web: 250 tests in 14 files (rules, AppRepTarget, AppPr, ExerciseLibrary, ProgressMachineWeights, TrainingBlocks), tsc, eslint, prettier, build. Mobile: typecheck, 97 tests in 9 suites.
- Browser, 320 to 440 wide: the page never gets wider than the screen. At 360 and below "at 77.3 kg BW · Tue 22 Dec" is cut and the PR badge goes under the date; both were so before (seen at 360). The new hint without a body weight wrapped at 320, so I shortened it; the new text was measured by putting it into the old build.
- Console: one or two 404s on the page before and after the change; I did not look into them.
- Not seen in a browser: the logger's rep target on an assisted lift (tested in AppRepTarget).

**At 56bb05c4:**
- Passed: test_record_rule (23 cases), test_derived_data, test_personal_records, test_border_impact, test_border_unlock_dates, test_profile_borders, test_account_archive, test_profile_badges, test_workout_app_import, test_conditional_baselines, test_border_history_queries, and the finding's test_assisted.py and test_blank.py. ruff.
- Web: recordRule, relativeStrength and AppPr tests (104), tsc, eslint, prettier, build (nothing in `frontend/` changed since). AppWorkoutRecovery: 175 of 184 passed, 9 hit the 5 s limit on the busy machine; those 9 passed with a longer limit.
- Mobile: typecheck; setDetails, training and savedWorkouts tests: 96 of 97 passed. "Resume reopens a saved workout, and Finish saves over it with its revision" does not see "Workout complete" within its 5 s here; it fails the same way with develop's rule files, so it is not this change. CI should confirm it.
- Together with #682, #683, #684, #696, C6 and D8 (temporary merge): test_record_rule, test_personal_records, test_border_impact, test_border_history_queries, test_profile_borders, test_profile_badges and test_derived_data pass. The comparison (variants b, c and d) gives exactly the same records, awards and dates as this branch alone when #682, #683, #684 and #696 are merged.
- First start: once 4.6 s more processor time for the 17 sample accounts (0.3 s an account), 6.0 s before. Later starts: no difference (0.4 s). Each read of the history for awards: 1 ms for the kept records (sample-heavy, everything in imported pounds).
- Conflicts now: `no-half-saves` (`account_archive.py`: keep its transaction and call `keep_former_records` on its session right after `rebuild_personal_records`), `exercise-list-one-glance` (release notes), and `keep-unlocked-rewards`, `popups-wait-for-home`, `unchanged-never-again` (`mobile/PARITY.md`, Known gaps: keep both lines). None with #682, #683, #684, #696, `bigger-set-rows`, `search-sessions` or D8. The November and mid-December branches and the working notes also conflict; I did not look at those.

## 7. For the reviewer: what to attack
- The word rule: "assisted" anywhere in the name, except on free weights. "Unassisted Pull-up" is not matched. "Assisted Dip" with a machine as equipment is help.
- An old workout edited after the update: the old record it held still counts for awards while the lift is in the workout. I accepted that.
- A backup restored into an account that has kept records of its own: both are kept.
- Older apps still judge by the old rule while logging; after the save the server's record counts. The baselines they read keep their fields.

## 8. Pictures (`/tmp/relay-review/media/records-assisted/`, 390x844)
- `assisted-60kg-help-before` / `-after` (30 kg of help yesterday): 60 kg was an All time PR; now it isn't.
- `assisted-20kg-help-before` / `-after`: 20 kg was nothing; now it is the All time PR ("8 reps with 20 kg help").
- `page-bests-before-390x844-light` / `-after-`: Heaviest set 55 kg and PRs beside the most help; now Least help 20 kg.
- `logger-ratio-60-before-390x844-light` / `-after-`: 0.72x BW and a record at 60 kg of help; now 0.28x and none. `logger-ratio-after-`: 20 kg (also dark).
- `page-top-before-390x844-light` / `-after-`: the chart of the same sets. After: all core sizes, light and dark; before: 390 light and 360.
- `card-after-390x844-light` (Top 20 kg, x BW), `page-no-bodyweight-after-390x844-light` (still with the longer hint).

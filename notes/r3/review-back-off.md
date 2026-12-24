# Review: feature/keep-back-off-weights (c128e2f0, base 6b2d36a1)

## Verdict: merge after fixes
Everything below was tested on the commit c128e2f0. While I finished, somebody else put uncommitted edits for fix 1 and the reference sentence into the worktree.
I checked a copy of them as of 03:27: `sameWeightKg` with 0.01 kg, the pounds table below comes out right, 146 of 146 tests in seven files pass, and three kilogram sessions are unchanged. They are not committed, and the pull request text still needs its correction.

The rule is right. Two fixes are needed first, both small: one wrong number in pounds, and two texts that no longer match the code.

## Fixes
1. **Should-fix, wrong number. Equal weights in pounds can count as different.** `lastSessionSet.ts:59` and `workoutSets.ts:69` compare kilograms exactly.
   A CSV import stores 185 lb as 83.915 kg (`tracker_csv.py:431`, three decimals); 185 typed in the app is 83.91458 kg. Reproduce: `node /tmp/relay-review/review-back-off/dust3.mjs`.
   | Imported 185x10, 185x10, 180x12; then set 3 typed as 185, all x12 | Next start | Set 1 to 195, ticked on |
   | --- | --- | --- |
   | Base | 190, 190, 190 | 195, 195, 195 |
   | This branch | 190, 190, **185** | 195, 195, **185** |
   It hits exactly the person who repairs a lighter set by hand. Fix: allow 0.01 kg in both comparisons, plus one test. I tried it in a scratch copy: 93 of 93 tests pass and the table gives 190/190/190 and 195/195/195.
2. **Should-fix, words.** `docs/TECHNICAL-REFERENCE.md:444` says weight passes on "only when both were suggested the same weight". Add the lead's exception: a set whose load was emptied, as after a machine change, takes the first load entered.
   The pull request text says the native machine swap "was adjusted to match". It no longer is: only four test files under `mobile/` change.

Optional, not blocking:
- A plan with a weight on set 1 only, for an exercise never done, leaves sets 2 and 3 blank; base filled them (`t1.mjs`). Today's split editor offers no weights, so only older or API-made plans can hit it.
- A weighted lift saved once without a weight stays blank next time until typed. Base filled it. For pull-ups the blank is right and base was wrong, so I would leave it.
- Lower the top set below the back-off (100 to 80, back-offs 90) and the next set shows more than was just lifted. Base showed 80 there but still 100 on the third.

## 1. Base against new
Two sweeps through the shared functions (70,000 random sessions) plus a count of what a person must retype. Per 100 sets, base then new:

| Session, person repeats last time | Wrong weight | Wrong reps |
| --- | --- | --- |
| Straight sets, falling reps | 1 / 1 | 48 / 2 |
| Top set and back-offs | 25 / 0 | 26 / 0 |
| Ramp | 83 / 1 | 79 / 0 |
| Drop sets | 19 / 1 | 34 / 3 |
| Failure, then lighter | 34 / 1 | 68 / 3 |
| Belt, then bodyweight | 36 / 2 | 68 / 2 |

- Better: back-offs, ramps, drop sets, failure sets, bodyweight after weight, planned 10/6/6, falling reps, dragged sets.
- Same: +2.5 kg on straight sets (26 / 26), +2.5 kg on everything, a deload in proportion.
- Worse: someone who wants the day's top weight on every set again types it once (back-offs 2 / 27, one bad day 4 / 37), or who goes lighter by one flat weight (25 / 43).
- Not in the builder's report: "Finish exercise" after only the top set logs the open rows as shown. In 4,000 back-off sessions base saved a heavier set than was lifted every time and a false best in 2,652. Here: 0 and 0.

## 2. The blank rule
Holds. With a weight on every set in history and no plan with a lone first weight, 40,000 sessions gave one unexplained blank (a set logged before a swap to another exercise). No deliberate blank is filled: clearing a weight by hand ends the suggestion. Removing the rule, or filling every blank, each breaks one test.

## 3. Drafts
Old app ticks a new draft, new app ticks an old draft, old app adds a set: all work, and the field survives. Junk in the field acts as missing. Server 1.4.2 also ignores unknown set fields. 366 to 405 bytes a set, so the 512 KB limit still holds about 1,260 sets. Saving picks named fields, so it cannot leak. Train together's own blank sets are never marked as suggestions, so nothing changes.

## 4. "All time PR"
The message is right by the documented rule (estimated 1RM over body weight). With the same lifts entered, base and new give the same record in every case I ran: none at 84 or 85 kg, one at 83.3 kg after 84 kg. The popup names the ratio and body weight. Base hid it only by suggesting the wrong set. Nothing to fix here.

## 5. After a bad day
Acceptable. The lighter number sits in the column under the heavier ones, and typing it once repairs it for good (except fix 1). Base made back-off users retype every session.

## 6. Native tests
All four follow from the shared rule: the weight passes on, the 7 reps stay, and `finishReview` types 9 because 7 is already there. Nothing else under `mobile/` changed. The lead's rerun of all four passed (19 and 16).

## 7. In the running app
Own build of c128e2f0. `sample-regular` and `sample-heavy`, both at 360x780, 390x844 and 440x956, with a top set and back-offs, straight sets, a ramp on one machine and an older session on another. Walks were split where a script step failed. Every step ran at all three sizes on both accounts, except the deadlift and reload on `sample-heavy` (390x844 only) and Finish (as listed).
| Step | Result |
| --- | --- |
| Start | 100/90/90, 80/80/80, 120/140/160, 50/45/45, as last time |
| Tick the top set at 102.5, correct to 105 | Back-offs stay 90x10 |
| First back-off at 92.5, then add a set | 92.5x10 reaches the last and the added set, also after a reload |
| Deadlift, 82.5 on the first | All three 82.5 |
| Change to the other machine, tick 205 | 200/170/170 loads, then 205/170/170 |
| Swap to an exercise never done, tick 40 | Next set 40, reps kept |
| Superset, tick a round | Each exercise keeps its own sets |
| Finish | Right sets saved, no `suggested` (`sample-regular` 360x780, `sample-heavy` 440x956) |

No console errors, no sideways scroll. After the superset walk Finish asks which machine each set used, because the walk had picked two; that is existing behaviour.

## 8. Rules and merging
- The new tests fail without the change: 31 of 145 on the base sources. No assertion was weakened.
- README, release bullet and release notes match the behaviour. API additive, shared modules only, `Platforms: both` present.
- `merge-check.sh`: no conflict with any other branch, and no other branch touches these functions.

## Pictures for the pull request
In `/tmp/relay-review/media/back-off/`, all looked at, sample data only, same session before and after:
1. `logger-back-off-start-before-390x844.png`
2. `logger-back-off-start-after-390x844.png`
3. `logger-back-off-start-after-360x780.png`
4. `logger-back-off-start-after-440x956.png`
5. `logger-back-off-top-set-ticked-before-440x956.png`
6. `logger-back-off-top-set-ticked-after-440x956.png`

Not the 390 ticked pair: only its "after" has the record popup over the list.

## Not checked
No phone or emulator. No timing. I did not rerun the native or backend tests. Superset and Train together with two live phones only through functions and the builder's own run.

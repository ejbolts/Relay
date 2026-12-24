# A2. Lighter sets keep their own weight

Branch `feature/keep-back-off-weights`, worktree `/home/user/wt/back-off`, head `bce0bc60` (3 commits on develop 6b2d36a1, not pushed).

## What changed
- **Starting a planned day.** A blank working or drop set takes the rep range's target weight only if its matching set last time (same
  kind, same position, or the last of that kind) was at that day's heaviest weight, or if there is none. Otherwise it keeps its own last
  weight and reps. No percentage. 40/35/35 comes back as 40/35/35.
- **Ticking.** Each suggested strength set remembers `suggested: {weight_kg, reps}` in the live draft. A tick passes its weight on only when
  both sets were suggested the same weight, and its reps only when those were the same too. A set without the field (older draft,
  resumed workout) behaves as before.
- **Unchanged:** weights and reps written in a split, `repProgression`, "+2.5 kg on the first of three equal sets" reaching all three, the
  saved workout (the field is never sent), and the screens (no new UI, no CSS).
- **Native:** gets the rule through the shared modules. One fix of its own: `withoutLoads` also clears the suggested weight, so the first
  load typed after a machine swap still reaches the next empty set.
- **Server:** no code change. It keeps unknown set fields and merges them; a new test pins that.

## Files
- Shared: `frontend/src/` lastSessionSet.ts, workoutSets.ts, workoutStartMovements.ts, workoutMovements.ts, workoutDraft.ts, exerciseSwap.ts
- Native: `mobile/src/features/workout/swapMachineSetup.ts`
- Tests: backOffSets.test.ts (new), AppRepTarget, workoutSets, workoutDraft, workoutFinish, backend test_active_workouts.py, native swapMachine,
  loggerState, workout, finishReview, restActivityWiring
- Words: README.md, docs/TECHNICAL-REFERENCE.md, docs/RELEASE-NOTES.md, frontend/release.json. `mobile/PARITY.md` is not touched: both apps get it.

## Existing tests changed
No existing web assertion changed. Four native files stated the old rule (set 1's 8 reps written over a set suggested 7):
loggerState and workout (expect 7), restActivityWiring ("80 kg × 7"), finishReview (types 9 instead of 7, because 7 is now already there and
retyping it changes nothing).

## Checks
| Check | Result |
| --- | --- |
| `tsc -b`, `npm run build`, eslint and prettier on changed files, ruff | passed |
| `npm run typecheck` in `mobile/` | passed |
| Vitest, 15 related files | 435 of 436. The other, "asks every time, from every type to every other", hits its own 30 s limit under load, on the base too; it passed here with a longer limit |
| `pytest tests/test_active_workouts.py` | 14 passed |
| Jest, `src/features/workout` | 246 of 254 in one run at load 30-40. Three were the old rule (fixed, 16 of 16 on a rerun). "Every type to every other" and the toast position passed alone |
| Still failing in Jest | "Browse all" in swapMachine (its Toast mock lacks `toastShowing`; 3 of 3 on the base too) and 2 in savedWorkouts, which also fail on the base |
| `merge-check.sh` | no conflict between this branch and any other |

`backOffSets.test.ts` covers the 14 histories of the challenge, pounds, a deload week, warm-ups, supersets, a machine change, a swap, sets added by
hand, older drafts and four weeks in a row.

## In the running app
Last time: squat 60 W, 100x8, 90x10, 90x10; Romanian deadlift 80x10 three times; leg press 120x12, 140x10, 160x8. Rep range 8-12.

| | Before | After |
| --- | --- | --- |
| Start, squat | 100x8, **100x10, 100x10** | 100x8, 90x10, 90x10 |
| Start, leg press | **160x10, 160x10**, 160x8 | 120x12, 140x10, 160x8 |
| Tick the top set at 102.5 | next set becomes **102.5x8** | next set stays 90x10 |
| Tick the first back-off at 92.5 | last set becomes 92.5x**8** | last set becomes 92.5x10 |
| Deadlift, 82.5 on the first of three | all three 82.5 | all three 82.5 |
| Pounds (sample-edge), 225x8 205x10 205x10 | **225x10, 225x10** | 205x10, 205x10 |

- Two phones on one account: a tick on B reached A with the back-offs intact; A was reloaded and went on; finishing saved the right sets
  and no `suggested`.
- 24 sizes (320-440 in steps of 10, the brief's phones, 1440x900): no sideways scroll. Light and dark. No new console errors (sample-edge logs the same 404 on
  the base).
- Pictures: `/tmp/relay-review/media/back-off/`, 23 files, before and after at 360x780, 390x844 and 440x956, plus dark at 390x844. All taken on 23 December.

## Does ticking get slower?
@@TIMING@@

## What a reviewer should attack
- **The price of "no percentage":** 80/80/77.5 no longer becomes 80/80/80, and after one bad day a lighter set stays lighter until the person changes it.
- Three equal weights with falling reps (80x8, 80x7): the weight still passes on, the reps no longer do.
- `latestExerciseSets` pads a short session with its last set, so doing only the top set of 40/35/35 suggests 40/40/40 next time. Existing rule, not touched.
- Sets with no weight (pull-ups without a belt) count as lighter than any weight.
- Resumed workouts and Train together partners' blank sets carry no `suggested`, so they pass numbers on as before.

## Not verified
Nothing was seen on a phone or in an emulator; native was only tested in Jest. Superset and machine-change days are covered by tests, not in the running app.

---

# Pull request text

**Title:** Keep lighter sets at their own weight

## What changed and why
You did 40, 35, 35 last time, and the next workout showed 40, 40, 40. Ticking a set also wrote its numbers over the next one, so a plan of 10, 6, 6
reps turned into 10, 10, 6.

Now back-off sets, drop sets and the steps up to a top set start at the weight and reps you did last time. Ticking passes new numbers on only between
sets that started with the same suggestion, so 2.5 kg more on the first of three equal sets still reaches all three. Weights and reps written in a split stay as written.

## How it was verified and how to try it
New tests cover 14 kinds of session, plus pounds, a deload week, warm-ups, supersets, a machine change, a swap and older drafts. In the running app with sample data:
start, tick, reload, a second device, and finish, in light and dark, at 24 sizes.

To try it: log a planned exercise with a rep range as one heavy set and two lighter ones, finish, and start that day again. The lighter sets keep their weight. Raise the top set and tick it: the lighter ones stay.

## Risks
- A set that was lighter only because of one bad day now stays lighter until you change it.
- With falling reps at one weight (8, then 7), only the weight passes on.
- The live workout holds one new optional field per set. The server keeps it without a change, older apps ignore it, and it is never saved with the workout.

## Android and iOS
Suggestion, not tested on Android/iOS: the app gets the same rule from the shared modules, and its own machine swap was adjusted to match. Worth trying on a phone: a planned day with back-off sets, and swapping machines before typing the first weight.

Platforms: both

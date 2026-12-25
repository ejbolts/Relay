# D12. Closest swaps first

Branch `feature/closest-swaps-first`, worktree `/home/user/wt/closest-swaps`, from `origin/develop`. Head 940618c4, pushed. PR text: `pr/closest-swaps.md`. Pictures: `media/closest-swaps/`.

## Done / left / next commands
- **Done:** rule, two tests (red before, green after), release bullet, before/after lists, look at the running app, PR text.
- **Left:** a reviewer; the pull request; one release-note conflict with #709 (keep both bullets).
- **To repeat:** `cd frontend && npx vitest run src/exerciseSwap.test.ts src/AppExerciseSwap.test.tsx --maxWorkers=2`; `cd mobile && npx jest src/features/workout/swapMachine.test.tsx`. Full lists: `/tmp/relay-review/closest-swaps/lists.txt`.

## What changed
`rankSwapAlternatives` in `frontend/src/exerciseSwap.ts`. Order: match, trains a main muscle, least extra muscle credit, recent use, name. Which lifts match, and their percentages, are unchanged.

**"Trains a main muscle" is my addition to the plan.** With least extra credit alone, a Lateral Raise offered shrugs before shoulder presses, and a leg curl offered calf raises before hip thrusts.

"Fewest other muscles" counts the credit, not the number of muscles. Counted as muscles, Dips stayed first for a bench press.

## Results
| | Today | With #676 (trial merge) |
|---|---|---|
| Lifts compared, old code against new | 93 | 153 |
| Same lifts and percentages | all | all |
| Lists with a new order | 78 | 144 |
| Clean and Jerk for a Romanian Deadlift | not in the library | 2nd -> 7th |
| Clean and Jerk for a leg curl | not in the library | 5th -> 12th |

- The first suggestions for the common lifts are in the PR text. With #676 one gets worse: Romanian Deadlift, see the PR text.
- **To judge:** with #676, Wall Sit comes first for Leg Extension. It is a hold, not reps.
- The library dump has no cardio. Cardio is covered by the unit test only.

## Tests
- `exerciseSwap.test.ts`: 2 failed before the change, all pass after.
- "asks every time, from every type to every other" (web, limit 30 s) and "asks every time" (mobile, limit 60 s) timed out at load 40+. With limits of 300 s and 600 s both pass. The limits in the repository are unchanged.
- `swapMachine.test.tsx` (mobile): 1 of 30 fails, `toastShowing is not a function` in its own Toast mock. It fails the same way with `develop`'s `exerciseSwap.ts`.
- Prettier, eslint, web and mobile typecheck, build: clean.
- App on 8393 (this branch) and 8394 (base), 360/390/440, light and dark: new order, Machine filter, choosing the first one. No sideways scroll from 320 to 440.

## Not done
- `wrap-check.mjs` was not run, because only the order changed. Nothing was tried on Android or iOS.
- **Assisted lift in Up next:** not the same shared code (`trainingSummary.ts`). #720 fixes planned days (`latestTopSets`). What is left is one line in `sessionTemplateFromWorkout`, `topWorkingSet(sets, loadKind(movement.exercise))`, and it needs #700 or #703 together with #720.

## Release note
`note-anchor.py` found no free place in the list; every place meets at least one open pull request. The bullet stands before "Small changes", where only #709 conflicts.

# D19: the first start on a new device is filled in

Branch `feature/first-start-filled`, folder `/home/user/wt/first-start`, pushed (last commit 782adbf8). Contains #684 (**merge #684 first**). No migration, no server change.
**Done:** cause found and proven, fix, tests, texts. **Left:** see "Checks".

## Cause (F5), proven
- The app shows its saved copy when the server needs more than 4 seconds for a list (`preferServer` in `api.ts`). On the first start that copy was the account
  as it was before the workout logged elsewhere: no workouts. The refresh then counts as finished, so the start did not wait any longer.
- The rows are filled once, at the start, from the history loaded at that moment. The line above them follows the history. The app asks again after
  about 5 seconds: the line became "stay at 185 lb", the rows stayed empty.
- Proof with develop's code: list held back 4.5 s in the browser = the same trace as in the finding (rows from 0 workouts, then the line). Under 4 s the first start is right.
  The reviewer's machine was so busy (load 43 to 77) that the list often took longer.
- It is not about a new device alone: any start on a slow connection after training on another device. Then the rows can also show the session before last.
- None of #684, #695, #696, #700, #703 fixes it.

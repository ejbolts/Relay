> **Finished, 25 Dec 01:00 UTC.** Head **b204efca**, pushed, no code change since the safe stop. Ready for the second look.
> **Browser, fresh build:** reps typed (12 stays 12), reps left alone, on to the other field, plan swapped and removed elsewhere, saved machine, deload, 360 px, 440 px dark: all as wanted. Ordinary start, tick, discard, finish: fine.
> **Start waits for the whole slow answer** only when the device has no saved copy of the workouts (its first full opening never finished). List held 25 s: without a copy 12 of 12 starts waited 24 to 33 s; with a copy 0 of 12 (2.4 to 6.7 s, load about 45).
> In 16 earlier runs where the copy was not looked at, 1 waited 23.7 s. Cause, read in the code: `preferServer` in `api.ts` has nothing to answer with, and `startWhenHomeConfirmed` in `App.tsx` waits for all opening reads. Not fixed: it would mean starting without any history.
> Scripts: `/tmp/relay-review/first-start/{focus,checks,starts,starts2,plain}.mjs`; results `m?.log`, `c-*.log`, `w?.log`.

# D19: the first start on a new device is filled in

Branch `feature/first-start-filled`, folder `/home/user/wt/first-start`, pushed (last commit 01651041). Contains #684 (**merge #684 first**; both release bullets need the same place).
No migration, no server change, no `mobile/` source change. PR text: `/tmp/relay-review/pr/first-start.md`. Pictures: `/tmp/relay-review/media/first-start/`.

## Cause (F5), proven
- When the server needs more than 4 seconds for a list, the app shows its saved copy (`preferServer` in `api.ts`). At the first start that copy was from before the
  workout logged elsewhere: no workouts. The refresh then counts as finished, so the start does not wait any longer.
- The rows are filled once, at the start, from what is loaded then. The line above them follows the history. The app asks again about 5 seconds later:
  the line became "stay at 185 lb", the rows stayed empty.
- **Proof on develop's code:** the list held back 4.5 s in the browser gives the same trace as the finding (0 workouts at the start, rows empty, line later). With a list
  under 4 s the first start was right. The reviewer's machine was at load 43 to 77, so the list often took longer.
- It is not only a new device: any start on a slow connection after training on another device. The rows can then also show the session before last.
- None of #684, #695, #696, #700 or #703 fixes it: none of them fills the rows again.

## Change
- New pure module `frontend/src/startRefill.ts`: when newer history arrives, every exercise the start brought in, and whose rows nobody has changed, is filled again
  with the same rule as at the start. Rows keep their keys. Typed, ticked, added or removed sets, swapped exercises and ones added by hand stay as they are.
- `WorkoutLoggerScreen.tsx`: remembers what the start filled in, and one effect on the history. Placed away from the lines #688, #693, #695 and #700 change.
- Release bullet "Slow starts" after #684's "Lighter sets"; one paragraph in the technical reference; the gap in PARITY's row "Workout logging".

## Checks
- **Failed before:** `AppOpeningData.test.tsx`, "fills in a workout started before a slow server had sent the newest history": line "stay at 80 kg", rows empty. Passes now.
- New rule tests 6. With the app tests of swaps, machines, rep targets, recovery and opening: 259 of 260 passed. The one that failed, "asks every time, from every type to every
  other", has its own limit of 30 s. With a longer limit it passes: 194 s without my change (#684 alone), 182 s with it (joined with the other branches). So the limit fails because of the load here.
- Browser, 390x844, sample account: list 4.5 s late (empty, then 185 lb x 12, 12, 8); a weight typed first, list 14 s late (kept); ordinary start, tick all, finish (saved as shown).
- `tsc -b` and build pass, eslint and prettier clean on the changed files, release tests 20. No pull request yet, so GitHub has not checked it.
- Merges without conflict with every open feature branch, except the three old ones that already conflict with develop.
- **Joined with #684, #695, #696, #700 and #703:** typecheck passes, 53 tests pass (refill rule, opening, repeat, search and repeat). Not driven in a browser together.

## To decide or to know
- **The suggested day** can still come from the older copy after 4 seconds on a slow connection. The reference says a start waits until the server has answered; after a slow answer
  the code does not. Waiting longer would hold up starts on a weak signal, so I left it.
- **Speed of the refill:** the late answer is already on the phone, but the screen takes it at the next check, about 5 seconds later. Taking it at once would touch `api.ts` and `App.tsx`.
- An exercise with one typed value keeps its other empty rows. After a reload before the history arrives, the rows stay as they were.
- The native app fills its rows once in the same way: read in the code, not tried.

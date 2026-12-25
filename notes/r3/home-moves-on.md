# D10. After finishing without signal, Home moves on

Branch `feature/home-moves-on-offline`, worktree `/home/user/wt/home-offline`, from `origin/feature/cardio-without-signal` (#727, 5047aa21). PR text: `pr/home-moves-on.md`. Pictures: `media/home-moves-on/`. Work folder: `/tmp/relay-review/home-offline/`.

## Done / left / next commands (25 Dec, 01:27 UTC)
- **Done:** rule, card, pop-up line, Start menu, tests, release bullet, PARITY, reference. First version pushed as 7a7449d9.
- **Left:** `bash t.sh` (related tests), build, `bash cases.sh` (every case in the app), pictures again after the shorter lines, wrap check, merge order, PR `{{checks}}`.

## How it works
`frontend/src/upNextDone.ts` (pure) says whether the workout Up next names is already done:
- **Split that follows workouts, or no split:** done by a workout the server has not counted yet, of a planned type, not older than the last counted workout.
- **Split by date:** done when every planned type is logged on that day, sent or not, until midnight. This also applies with signal.
- **Not done:** rest day, split to update, refused or discarded workout, a resumed one (it was counted before), one the server already has although its answer was lost.

The phone doesn't work out the next split day itself. The server's rules (rest days, skips, other devices) would have to exist twice.

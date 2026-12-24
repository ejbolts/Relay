# A18 handover, 24 Dec 10:05 UTC
**Superseded: A18 is finished, see split-wraps.md.**
Branch `feature/split-editor-in-one-piece`, `/home/user/wt/split-wraps`, head `2b9d853a` (A9 `acc5b0b0` merged in), pushed, clean. No servers running (my ports 8283, 8284).

## Done
- All code steps up to `75f1b578`. 182 related tests in 23 files passed at `93321922`; `2e88647f` and `75f1b578` after it change CSS only. `tsc -b` clean at `2b9d853a`.
- On the base and on `75f1b578`, same day, fresh copies: wrap check (`split-wraps/w11-*`), size sweep 320 to 440 at 100, 150 and 200 % in light and dark (`batch11.log`), before/after pictures (`media/split-wraps/`).
- Layout comparison for the exercise card (`layouts.mjs`, `layout-*.png`).

## Not done
1. Related tests on the merged head: the run was lost in the restart.
2. Sweep of the whole split library: `sweep-lib.mjs <port> <before|after> <account> [scheme]`. The old sweep only covered Templates.
3. `hit.mjs`: the real touch area of the "?" beside Weekly volume.
4. Look through `media/split-wraps/`, the workout type exercises editor and 1440x900.
5. Build, `merge-check.sh`, `r3/split-wraps.md` with the draft PR text.
Each needs a build of the head and servers started with `tools/serve.sh <port> <worktree>`.

# D10. After finishing without signal, Home moves on

Branch `feature/home-moves-on-offline`, worktree `/home/user/wt/home-offline`, from `origin/feature/cardio-without-signal` (#727, 5047aa21). Head ed9aa5d9, pushed. PR text: `pr/home-moves-on.md`. Pictures: `media/home-moves-on/`. Work folder: `/tmp/relay-review/home-offline/`.

## Done / left / next commands (25 Dec, 03:23 UTC, stopped for the usage limit)
- **Done and pushed:** rule, card, pop-up line, Start menu, tests, release bullet, PARITY, reference, pictures, PR text. Nothing uncommitted.
- **Left, two small looks at the final build.** They waited 28 minutes in `heavy.sh` without getting a place:
  1. Home's done card from 320 to 440 pixels with the shared wrap rules, and a picture at 320.
  2. Finishing the second of two workouts without signal, and both being sent.
- **Next step:** `/tmp/relay-review/heavy.sh bash /tmp/relay-review/home-offline/both.sh` (in the background; starts and stops its own server on 8393). Then read `last.done`, `wrap2.log`, `case6-two.log`, `wrap-320.png`. If all is well, nothing in the branch changes.
- **Then:** a reviewer, and the pull request.
- **To repeat the rest:** `bash t.sh` (related tests); `bash serve2.sh` (8393 this branch, 8394 #727); `node main.mjs 8393 after`; `node cases.mjs 8393 <refused|discard|cardio|calendar|midnight> <account>`.

## How it works
`frontend/src/upNextDone.ts` (pure) says whether the workout Up next names is already done:
- **Split that follows workouts, or no split:** done by a workout the server has not counted yet, of a planned type, not older than the last counted workout.
- **Split by date:** done when every planned type is logged on that day, sent or not, until midnight. **This also applies with signal.**
- **Not done:** rest day, split to update, refused or discarded workout, a resumed one (it was counted before), one the server already has although its answer was lost.

The phone doesn't work out the next split day itself. The server's rules (rest days, skips, other devices) would have to exist twice.

`FinishWaitingNote.tsx` holds the reason for Share and Resume. It is its own file so that `feature/finish-says-what-you-did` and `feature/next-reward`, which change the same pop-up, merge without a conflict.

## In the app
The connection is cut by a proxy between the browser and the server, so the service worker is cut off too.

| Case | Result |
|---|---|
| Finished without signal; closed and opened again | "Done today", no Up next in the Start menu |
| Signal back | sent once, then the split's next day (a rest day here). "Done today" stays until the new figures are there; #727 shows the finished day again for some seconds |
| 00:20 the next day, without signal | "Done yesterday" |
| Discarded without signal | Up next |
| Refused (422) | Up next and the review card with Discard and Review workout |
| Cardio only, lifting day next | Up next |
| Two on one day | "Done today" after the first, and the second starts from there. **Finishing the second was not seen**: the script stopped at the app's "No working sets" question (fixed in `lib.mjs`, not run again) |
| By date | Done today, until midnight. Before, it offered the same day again |

## Tests
- Red before: with #727's `App.tsx`, `TodayScreen.tsx` and `FinishedWorkoutPopup.tsx`, 3 of 19 fail (the three new ones that show the change). `upNextDone.test.ts` is for a new file.
- Green: 349 tests in 16 related files. After moving the reason into its own file: the four closest files again, 37 tests.
- Trial merge with #724, #716, #712 and #720: no conflict, 38 tests in five files and the typecheck pass.
- `merge-order.py`: no pair conflicts with this branch.
- eslint, Prettier, `tsc -b`, build: clean. No `mobile/` source changed, so no mobile tests were run.

## Wrap check
`wrap.mjs` uses the shared rules of `wrap-measure.mjs` at 16 widths from 320 to 440. It ran on the build before the reason moved to its own file; the text and styles are the same.
- **Pop-up:** one finding, the workout's name in the title on two lines at 320 to 340. This change doesn't touch the title. The new line takes two lines at 320 and 330, one from 340.
- **Done card: not proven.** "New border unlocked" lay over Home by the end, so the shared rules may have measured that instead. `wrap.mjs` now closes it first. The pictures at 360, 390 and 440 look right.
- My own "2 lines" and "clipped" lines in `wrap.log` are not reliable: they call "Done today" two lines where the picture shows one.

## Good to know
- "Start another workout" starts the same empty workout as "Empty" did, so its type is still the one the server suggests. Not changed.
- The app draft kept on the server shows an open workout on another phone as "In progress". That card comes before this one, as before.

## Not done
- Nothing on Android or iOS. The native app doesn't use the rule yet (`mobile/PARITY.md`).
- No independent reviewer yet.

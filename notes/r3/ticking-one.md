# B10, ticking a set redraws only its exercise: DROPPED by the agreed rule (25 Dec, 05:36 UTC)

Branch `feature/ticking-one-exercise` (e57f893a, from B2's 754bc55f) stays pushed and is not to be opened. #738's newer commit was not merged in, because the work stopped before that. No pull request, no release line, no PARITY entry.

## Why
The rule: 15 of 18 rounds, or a real tick needs clearly fewer calls, about half. Neither holds.

| | Before | With B10 | |
| --- | --- | --- | --- |
| Tick, timing (18 rounds in turns, 8 exercises, 4x slowed) | 633 / 662 ms | 519 / 576 ms | faster in 14 of 18, one short |
| **Tick, function calls** (`sample-regular`, 5 of 5 really ticked on both, median) | 356,268 | 319,437 | **10 % fewer** |
| Add set, calls | 204,955 | 108,790 | 47 % fewer, but faster in only 7 of 18 rounds |
| Type a digit, calls | 211,074 | 110,707 | 48 % fewer, faster in 23 of 36 |

Logs in `/tmp/relay-review/ticking/`: time1.log, time2.log, calls.log. The earlier tick row in calls-new-tick-invalid.log is wrong: nothing was ticked there.

**The reason:** a tick changes the counted sets, so the app, the logger and Home really have something new to show. The eight cards are a small part of that. Adding a set and typing change nothing outside the logger, so there the cards are half of the work.

**Diagnosis only, not a proof** (diag.log): calls until the frame with the answer 283,567 to 165,710 at the median, but the single ticks spread from 141,325 to 401,560 before and from 125,161 to 176,466 after. This split was made after the count had failed, so it must not be used to pass the rule.

**Guess, not checked:** the total falls by only 37,000 calls although leaving seven cards alone saves about 96,000 when adding a set. Drawing Home later may cost extra draws of its own.

## State of the code, if someone takes it up again
- `CachedTabPanel.tsx`: Home behind the workout is drawn after the tap. `rememberedCard.tsx` with four changed lines in `WorkoutLoggerScreen.tsx`: a card is drawn again only when something it shows changed.
- 27 of 27 tests of the branch pass (t3.log), types pass (tsc2.log, exit 0). Trial merge with #712, #730 and #727: no conflict, 574 of 574 tests in 32 files pass (trial.log).
- NOT done: the comparison of all cards on both builds in a browser (`same.mjs`, never run), the ordinary workout in a browser, a second device, the merge with b1f03752.
- A next try should start at what a tick makes the app and Home draw (`node diag.mjs sample-regular 8358 names`), not at the cards.

## Mistake to know about
On 25 Dec between 02:08 and 02:13 UTC two profile runs went to the `back-one-place` server on port 8361, because mine had failed to start there. `sample-heavy` got two extra plans ("Eight 465806" and "Eight 559190", the second one active) and lost any open workout. Reported to the lead at once; nothing repaired. All my scripts now refuse a port that is not mine (`own.py`).

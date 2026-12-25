# Review of D10, Home moves on (feature/home-moves-on-offline, ed9aa5d9)
Independent reviewer, did not build it. 25 Dec, 03:36 to 03:51 UTC. Scripts, logs, pictures: /tmp/relay-review/review-home-moves-on/ (server stopped, nothing left running).

**Verdict: merge after small fixes.** The normal case works. Two states are wrong, two sentences in the PR text are wrong.

## Must fix
1. **By date, next morning without signal: Home is stuck on yesterday.** Split [upper, upper, lower], Upper done and synced, 08:00 the next day offline: "Done yesterday / Upper body day / Start another workout". No line saying why, no Up next in the Start menu, for as long as there is no signal. Today has a planned Upper: the week card says "Upper body planned" and its sheet starts it. #727 would still offer the stale day here (read from the code, not run): right in this example, wrong when the two days differ. `upNextDone.ts:67-75` returns done with `nextAfterSync: false` for a past date; `TodayScreen.tsx:608` then shows no line. Smallest fix: a line for this case, e.g. "Today's workout shows once you're online." Better: today's day; the phone already works it out for By date (`splitStepOnDate`, `plannedDayOn`). Add a test. Proof: `b.log`, `b-next-morning.png`.
2. **A workout from before the split's start marks the day as done.** Split that follows workouts, starts today, next Upper. Without signal, log Upper for yesterday (week card > yesterday > Create workout). Home: "Done yesterday", Up next gone from card and menu. After syncing the server still says Up next: Upper. `upNextDone.ts:78-85` doesn't look at `split.start_date`. Fix tried in a copy: compare with the later of `start_date` and the last counted date; the case is then right and the 12 rule tests pass (`fix/upNextDone.ts`). Proof: `c.log`, `c-earlier-day0.png`.
3. **PR text, "one added to an earlier day don't mark the day as done": not true.** On a split running for 10 days, Upper added to yesterday gives "Done yesterday". That behaviour is right (the server then names Lower), the sentence isn't. True: "one added to a day before your last workout". Proof: `c.log`, `c-earlier-day-10.png`.
4. **PR text, "Once the workout has synced, the next day of your split appears" and "To try it":** not on a split by date; there it is midnight. "One line says when the next workout appears" is also not true by date (no line). Say which split is meant.

## Should fix (text)
5. "A second copy of those rules on the phone could name the wrong day": the phone already has such rules (`trainingSplit.ts` splitPreview, `plannedDay.ts`), and they do name the wrong day here. Next morning offline, Home says "Done yesterday" while the week card says "Upper body planned" for today and offers "Start Upper body", the finished workout. Not new, but the release bullet says "instead of being offered again". Name it under Risks or make a follow-up. Proof: `e.log`, `e-8397.png`.
6. By date with signal, **Skip** also disappears once the day is done (`App.tsx:3012`). Not mentioned.
7. "349 related web tests" ran before the last commit (02:23); after it only the four closest files (37). Say so.

## Tried and fine
- By date with signal: Done at once; a second device changing type or date brings Up next back in 2.5 to 6.5 s, and Done returns when it is changed back.
- Home left open over midnight with signal: the new day within 1 s.
- No split: Done today, menu without Up next.
- Other account on the same phone while the first one's workout still waits: its Up next stays in the Start menu (its card showed an open workout).
- A different type (push on an Upper day) leaves Up next.
- Card and pop-up in dark at 320, 344, 360, 390, 440: nothing cut off or too wide; looked at 320 dark, 320 light, 360 pop-up light, 390 dark. At 320 "syncs." and "synced." stand alone on a second line.
- Builder's logs back the PR table. His two open looks passed at 03:31 (`wrap2.log`, `case6-two.log`); his report still lists them as left.
- Tests: 3 of 19 fail on the old code (`trial-red.log`); 12 rule tests counted and passing. #727 has one newer commit (test only); merges clean.

## Read, not run
Refused, discarded, resumed, lost answer, several types on one day, rest day, delete with Undo.

## Not tried
200% text, reduced motion, keyboard, screen reader, slow connection, skip then done, base #727 side by side, trial merges, full suites, Android/iOS.

## Own slips
One vitest call with a wrong root ran about two minutes outside heavy.sh before I stopped it, and one browser script ran without heavy.sh.

# Re-check of 656eb426 (25 Dec, 04:02 UTC)
- Rule against the server (diff/gen.py, diff/cmp.ts): 18,017 random By date splits (1 to 28 days, rest, mixed, skips, archived/removed types, start before/after, 1 to 35 days offline): today's day is the same every time. One difference, 397 times: on a REST day whose next training day has an archived type, the server gives no next day, the phone names the one after it (plannedDay.ts nextTrainingDay, as the week card's sheet already does). Harmless, optional.
**Verdict: the code can merge. Two PR sentences need a change first (text only).** Both faults are fixed.

Must fix (text)
- "After closing the app: ... also after midnight ("Done yesterday"). Once the workout has synced, the next day of your split appears." Only true for a split that follows workouts; say so. By date shows today's day instead (the next bullet).
- "offer today's planned workout": the day is right, the exercises not always. A By date split can hold a routine (routines.py:327-341). The morning after offline the phone sets `routine_day` to null (upNextToday.ts:37), so the workout is filled from the type's saved exercises or the last session, where the server gives the routine's. Name it under Risks. Read in the code and pinned by his own test, not seen in the app (my split change dropped the routine). Optional code: after a rest day the kept `next_training_day` already holds that routine day, and it is thrown away.

Should fix (text)
- The trial merge with 38 tests and the typecheck is from 01:42, before this commit. "No conflict" was checked again, the tests with the others were not.
- "725 tests in 47 files" and "four fail without it": I found no log for either (three red are in trial-red.log).

Seen in the app, offline (g.mjs, g-rest.log, g-rest.png, 390 light)
- +1 day, own (custom) type: right day at once, no flash of "Update your split". +2 days: "Rest day", Start menu offers Lower. Home left open over midnight: moves on to Lower by itself; Start workout opens a Lower workout.
- g-routine.log: +1 day Pull, same as the server's day and the week card's sheet.
- His b.log and c.log show both faults gone. 17 rule tests counted (13 + 4). dist (03:52) contains the rule; upNextToday.ts was saved again at 03:55, but the built rule has the same logic (read in the bundle).
Not tried: 200% text, dark or other widths for the new state (same card as before), skip while offline, side by side with #727.

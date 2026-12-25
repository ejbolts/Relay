# Review of C5 "Your next reward" (feature/next-reward at 80be4f5c) - working notes

## Findings so far
1. (rule, proven) "A season is only named if you reach it with a week off and two rest days a week" is NOT true. The rule
   leaves a quarter of the days left, which is a week only from 28 days left. Sweep of every state (target, days left, pace 1-7):
   Christmas named in 892 states, a week off loses it in 237 (27 %), up to 26 days left (1/12, 26 left, 4 a week).
   The branch's own test names 7/12 with 8 days left for a daily trainer. "Two rest days a week" holds (0 broken).
2. (rule, proven) `border.days_left` comes from the kept copy, not from today: a copy of 22 Dec names Christmas 2026 on 2 Jan (offline / first seconds).
3. (optional) hours in the pop-up: 99.0 shown (99.08 real) + 57 min -> "99.9 / 100 hours" though the server awards it.
4. (optional) back after a long break: 43/50 and no workout in 8 weeks, or one: no next reward, only the count. Named again after the second workout.
5. (checked, ok) Row 43/50 and 26 = Collection header "26 of 99" = server. Back, Escape and Enter: Collection closes, focus returns to the row. No console errors.
6. First sign-in on a device: the row comes in when the Collection has been read and pushes the stats and calendar down (one shift, 0.05, 9 s on this loaded machine).
7. (should-fix) Heavy: "47 collected" floats: 23 px above, 26 px below. `.next-reward-count` (profileBorders.css) loses to `.settings-panel > p` (styles.css:7123, margin .55rem 0 .75rem), so its own margin -0.4rem 0 0 never applies. Write `.profile-identity .next-reward-count`.
8. (ok) Friend's view: no row, no count; API sends only what develop sends (profile_border_unlocked_on), no progress.
9. (ok) Row one piece at 12 widths 320-1440; 200 %: over the card by a few px at 320/330 only, base is cut there too.
10. (ok) Tests: 56 + 79 pass, eslint 0, prettier clean (PARITY.md warns on develop too, not in CI).
11. (ok) New: row "Next: First Steps, 0 / 5 workouts"; Collection opens on First Steps; "Choose a strength standard" opens the editor with Male focused, nothing saved on the server; Back leaves the profile for Home (as before).
(machine restarted 02:41; server and browser started again)
12. Joining with C4 (read at 366c736e): the advice is mostly right, one part is not. C4 now also lists lifts that got better without
    being a record (`news.lifts`, up to 3 + "and n more"). "No lift is a record" would put the reward under them. Condition should be
    `!news.lifts.length && !news.tip` (decided once, when it opens). C4 also queues the workout BEFORE it builds the summary, so
    "another workout is waiting" must be read before `finishedQueue.queue(payload)`; its FinishContext needs the whole summary, not Pick<machineChanges|plateaus>.
1b. The person this hits: at 3 a week the row names Christmas only on 22-28 December, when a week off loses it. Fix, nextReward.ts daysAway():
    `const spare = border.days_left - 7; const free = (spare * TRAINING_DAYS_A_WEEK) / 7;`
    `return days <= Math.min(border.days_left * SEASON_ROOM, spare) && left <= free ? days : null;`  -> 0 of 655 states lost. Tests next(8,12,14), next(7,12,8,...) change.
13. (optional) focus ring on the row is square (no border-radius); before/after pictures of the profile were taken on different data (44 workouts, 25 Dec / 43, 22 Dec).
14. (ok) Edge at 320: long name, Iron Lady 6,081 / 7,300 t; no animation runs in the row, with or without reduced motion.
15. The PR text's own simulation shows finding 1: six of the nine rewards named and not earned were Christmas borders.
16. (ok) Finish online, live: pop-up "Next: Regular 44 / 50", profile straight after: row 44 / 50, tile 44, server 44.
17. Offline finish: pop-up says 44 / 50, the profile's row says 43 / 50 (its "Workouts" tile also 43) until back online, then 44 within 3 s.
    Deleting a workout from another client: 43 within 4 s, equal to the server. PR text only says "for a few seconds".
Not tested: import, own typecheck (waited 20 minutes in the queue, stopped), 2 January in the running app (rule only), real devices.
Verdict: merge after small fixes (1 must; 7, 17, 12, 2 should).

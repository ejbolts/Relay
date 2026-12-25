# Review of B2 "Quicker live workout" (feature/quicker-live-workout, 754bc55f)
Started 25 Dec 02:06 UTC. Evidence: /tmp/relay-review/rv-quick/. Findings as I go.
- CSS read: `homeLayout.css` second rule `.pulse-card-header.pulse-card-header ~ :last-child` weighs 0,5,0, the old one 0,4,0. It now beats `.friends-activity > .friend-activity-list {margin-bottom:0}` a few lines below (the "one computed margin" the builder saw). No box moves, but naming the class once gives exactly the old weight.
- Base, offline, new day (newday.mjs): after returning to the app the date on Home moves on within 1 s. Checking whether B2 keeps that (the sync's status was what redrew the app).
- **MUST-FIX, proven:** the app left open into a new day, offline. Base: coming back moves Home to the new day after 0.4 s (date, week strip, check-in, goals). B2: still yesterday 20 s after coming back, never by itself (nd-off-8371.log / nd-off-8372.log, newday2.mjs). Cause: `localDate()` is only read when App draws; the sync's status was what drew it on return/every poll. Also hits D10 `home-moves-on-offline`, whose "done until midnight" is worked out in App's render.
- Outside the logger, changes shown at the same moments on both builds: tick, untick, add set, weight, rename+type, day, exercise removed, pause, ended, from this and another phone (live-*.log).
- Losing training: same results on both builds, nothing lost (fail-*.log, fail5-*.log): 503 twice, answer lost, answers 3 s late with tick/tick/untick, offline and back, page closed right after a tick, question about two phones (shown after 1.2 and 1.5 s, choice kept).
- B2's own and closest tests: 6 files pass. eslint and prettier clean, tsc and build pass.
- Trial merge of B2 with #731, #713, #716, #712, #732, #692, #699, #730, D10: no conflict in code. (mix tree /home/user/wt/rv-quick-mix, to be removed.)
- Home after the workout (rest.mjs, sample-heavy): minimised, turned wider or narrower behind it, finished: 0 of 52 boxes moved afterwards or differ from a fresh start, both builds.
- 02:41 machine restarted. From here heavy commands go through heavy.sh. Still open: css rules on the merged build (css.mjs), new-day fix on the merged build (nd-off-8373.log), counts (count.mjs), tests of the merge (tests-mix.log).
- PR text: the timing table is exactly what time1.log and time2.log give (recomputed: 526->268, 353->190, 461->404; 16, 17, 12 of 18). "No screen looks or behaves differently" is not true until the new-day fault is fixed.
- **Fix for the new day** (`frontend/src/App.tsx`, after `const dashboardDateRef = useRef(localDate());`, line 479), tried in the mix tree:
  `const [, setDay] = useState(localDate);` and an effect with `const look = () => setDay(localDate());` on `focus`, `visibilitychange` and every 30 s, cleaned up on unmount. Same string = no redraw. Add a test: offline, date moves on, `visibilitychange` -> Home shows the new day.
- By reading: sign out and a second tab go through the same two events (change event, `storage`) and `shownOf(null)` differs from any workout, so both still redraw.
- Fix proven: merged build + the fix, offline, untouched: Home moves to the new day by itself after 1.2 s (nd-off-8373.log).
- CSS on the merged build (#692, #699, #732 on top): old rules put back on the same page move 0 of 366-445 boxes: 360 and 690, normal and side by side (sample-heavy), editing (sample-regular, movement stopped). On B2 alone 0 of 309-324, while taking the rules away moves 27-35. Side by side was forced by me through the span, not chosen in the menu. On the merged build taking the rules away moved nothing either, so that check is weaker there.
- Restyled per tap, my own count, sample-heavy, median of 4 (count-*.log): add set 3,057 -> 1,411; tick 2,970 -> 848; tap a weight 3,051 -> 909. PR text's sample-regular figures fit.
- Own timing run: not done, machine at load 15-50.
- Merge of B2 with #731, #713, #716, #712, #732, #699, #730, D10 (plus the fix): the 6 related files pass, among them the question of #731 (useWorkoutSyncQuestion, AppFinishedElsewhere) and #713's AppWorkoutConflict. B2 against `one-number` alone merges clean (its PARITY.md clash is with another branch); not run together. #727 and #728 only checked for text conflicts (D10 holds #727).
- Cleaned up: servers 8371-8373 stopped, both worktrees removed. The tried fix: /tmp/relay-review/rv-quick/new-day-fix.patch.

## Verdict: merge after small fixes
1. must-fix: the new day (App.tsx:479, above). 2. should-fix: homeLayout.css second rule, name `.pulse-card-header` once.
Not tested: own timing run; two tabs, sign out, undo, cardio, train together, sharing and muscle notifications in the running app (code read only, or not at all); the tour and the notification pages (builder's word); #727/#728/one-number in the app.

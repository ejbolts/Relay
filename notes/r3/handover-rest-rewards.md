# Handover C2 (rest-rewards) and C6 (rewards-years), paused 23 Dec
Branch `feature/rewards-allow-rest`, /home/user/wt/rest-rewards, WIP commit 958f6f8c on 46457f81. C6 not started, no worktree yet.
**Done (server only):** `backend/app/runs.py` (shared `run_lengths(counted, TimeOff)`, same reading as C1; week_streak.py can use it later);
the seven rules, texts and two names in `profile_borders.py`; `first_rule_date`; tests `test_runs.py`, `test_border_time_off.py` (stored
date, no stored row, new holder, one short, 24 random histories); `test_border_streaks.py` and `test_profile_borders.py` restated.
**Decisions:** no stored row and the old rule met by FIRST_RULES_UNTIL (31 Mar 2027) = dated by the old rule, else by today's.
Text says "within any 90 days", not "three months" (92 days would not be true). No `attempt` for windows (old apps would word a pace);
`streak` carries current and best instead, so web and native show both. Months now show the open run, not the best ever:
a locked Four Seasons can show LESS than before (e.g. 9/12 to 2/12, with "Best 9 months"). Needed for C6's 2 to 5 years; challenge it.
Weigh-ins still count (removing them would be stricter). Autumn: 24 days planned, from the design; REWARDS.md gives no number.
**Not done, C2:** `months` in `UNITS` of profileBorderStreak.ts and the comments in types.ts; release bullet after "Badge progress"
(json + md); PARITY if needed; docs check; frontend and mobile checks; build, screenshots, dark, wraps; timing; report; tell main.
**Next step:** in /tmp/relay-review/rest-rewards/holders: `rm -rf data; cp -r keep data`, then
`SIM_BACKEND=/home/user/wt/rest-rewards/backend python read.py` (slow, over 5 min). It compares with 160 accounts the BASE code wrote
(85 opened, 75 never opened; its answers are in old.json). Then finish C2, then C6 from its branch.
**Distrust:** read.py was stopped before it printed anything: there is NO base comparison yet, only the pytest reference written by me.
The last wide pytest run (9 award files, pytest2.log) reached 100% with 116 dots and no failure; quiet mode prints no summary line.
Locked In can be earned without Seven Strong in an odd pattern (6 days on, 15 off, five times). Nothing was looked at in the app.

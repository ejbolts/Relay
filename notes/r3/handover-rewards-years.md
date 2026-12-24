# Handover: C6 "An Autumn season and seven levels" (paused 24 Dec 2026, about 03:50 UTC)

**Finished on 24 Dec, 05:35 UTC, head ee63a576. Everything below is history; the result is in `rewards-years.md`. Only the commands are still useful.**

Branch `feature/rewards-for-years`, worktree `/home/user/wt/rewards-years`, head **61a280fb**, committed and **pushed** (equal to origin), working tree clean.
It is stacked on C2 `feature/rewards-allow-rest` at 9d99803f. No PR opened. My servers (8291-8294) are stopped by pid; their data copies are gone. I had no timing job queued;
the ones waiting in the lane belong to other agents. Machine load was 45-85 all session, so many timings below are slow.

## Done

- Rules, art, tier row, tile names, release bullet (both files, after "Friends' collections"), PARITY.md bullet (after "Christmas border lights").
- Backend: `test_border_events, _long_term, test_profile_borders, _time_off, _unlock_dates, _families, test_profile_unlocks, _collection, test_border_impact, test_profile_badges`: 194 passed. ruff format and check clean.
- Frontend: tsc and build passed; Vitest 7 collection/avatar files 97 passed, UnlockSpotlight/awardPace/release files 52 passed; eslint and prettier clean on the changed files.
  `mobile/PARITY.md` fails prettier, and so does the version before my change.
- Mobile: typecheck clean. Jest `collection award avatar`: 13 of 14 passed; "your collection loads in one request and is kept on this phone" failed once in a 302 s run and passed alone in 37 s (13 of 13). I did not keep the first error text.
- 160 random accounts written by the base (`/tmp/relay-review/rewards-years/holders/read0.log`, `read1.log`): 0 lost, 0 moved, 0 workout links changed, 0 unworn. Gained of C6: Old Guard 44, Eight Seasons 44, Twelve Seasons 11, Living Legend 1.
  1 new celebration in 160 (which border it was: not looked at).
- Five-year simulation with the final rules: `/tmp/relay-review/r3/pacing.md` is ready for REWARDS.md. Longest wait shrinks for all eight; four people still wait 224 to 264 days once.
- App, sample-heavy light, 23 sizes from 320x568 to 1440x900: one tier row everywhere, narrowest cell 44 x 44, no lone numeral, no sideways scroll, no console errors. Base at 360: 35 x 32 px buttons, "Bench Club / II" and three more lone numerals.
- Looked at: light 320/360/390/440, dark, OLED, Stained light and dark. Friend's collection measured light and dark at 320/360/390/440 (one row, no errors); its pictures not looked at yet.
- App without the new art (base web with the new server's answer, `extras/oldapp-*.png`): plain photo, name, requirement, date and Take off all there, nothing breaks. This stands in for an old native build; the native app itself was not run.
- Media: 60 files in `/tmp/relay-review/media/rewards-years/`.

## Next steps

1. **C2 review is in: `/tmp/relay-review/r3/review-rest-rewards.md`, "merge after fixes"; nothing of it is done.** (a) use `holdUnits` in `SharedCollectionDialog.tsx`, `SharedBorderAvatar.tsx`, `UnlockSpotlight.tsx`;
   (b) reword the "Time off" release bullet, which promises too much. Fix in `/home/user/wt/rest-rewards`, commit, push, then merge that branch into C6 (no history rewriting). I read only its first 45 lines.
2. **Wrap check, "New" is not empty** (`/tmp/relay-review/rewards-years/wrap/wrap.md`, 7 new, 11 fixed):
   - 4 rows: "Cardio-maniac" breaks inside the word. That is my soft hyphen in `tileName`; before, the word stuck 6 px out of its tile. Decide: keep and explain, or find another way.
   - 1 row: "Unlocked 29 Nov 2026" over tier "II" by 4 x 3 px at 440 (`collection/border details`). Not explained; look at its crop. May be real, as the tier row is placed absolutely.
   - 2 rows: sample-edge's unfinished-workout dialog, not mine. 1 state not reached (sample-edge badge details).
3. **Reduced motion is not proven.** `extras.mjs motion` counted 2 to 31 running animations with `reduce` in the preview picture. Compare with Veteran and Four Seasons on the base before judging; it may be the existing effects or a very short duration.
4. Autumn pictures (`collection-autumn-example-*`): Autumn was inserted into the answer with New Year's dates, so they say "Starts in 8 days" and "Unlocked 20 May 2027" together. Set its time fields properly in `extras.mjs`, retake, and label them as an example.
5. Compare all sample accounts by API, base against mine, on **fresh** servers (sample-heavy's and sample-regular's unlocks were marked seen on 8293): lost, moved, worn, celebrations.
6. Popup on release day for sample-heavy on a fresh server. By rule only unlocks from the last 30 days are celebrated (`test_border_long_term.py`), not seen in the app.
7. First-read and steady cost through the timing lane (C2 numbers are in its report; none for C6).
8. Look at new and regular accounts at the core sizes, and badges with the tier row on top. sample-edge only through the wrap check.
9. Write `/tmp/relay-review/r3/rewards-years.md` (not started) with the draft PR text, then hand back both branches.

## Commands

```
T=/home/user/Relay/docs/reviews/2026-12-24-app-review/tools; cd /tmp/relay-review/rewards-years
(nohup taskset -c 2,3 $T/serve.sh 8293 /home/user/wt/rewards-years > serve-8293.log 2>&1 & echo $! > serve-8293.pid)   # mine; wait for "startup complete" (up to 5 min under load)
(nohup taskset -c 2,3 $T/serve.sh 8294 /home/user/relay-base > serve-8294.log 2>&1 & echo $! > serve-8294.pid)         # base
SHOTS=0 taskset -c 2,3 node look.mjs 8293 sample-heavy after 320x568,360x780,390x844   # tier row, names, sideways scroll; TALK=1 prints each
FAM='[["name","tile regex",tier]]' DPR=3 TAG=oled LOOK='{"darkStyle":"oled"}' node look.mjs 8293 sample-heavy after 390x844 dark themes
taskset -c 2,3 node extras.mjs friend|autumn|oldapp|motion
bash before.sh                                    # all before/after media
taskset -c 2,3 node $T/wrap-check.mjs --port 8293 --screens collection,friend-profile --widths 320,344,360,390,412,440 --baseline /tmp/relay-review/a-wrap/baseline.json --out ./wrap   # 45 min; no --touch
/tmp/relay-review/rest-rewards/api.py             # sample accounts, ports 8292 (base) and 8291 (mine) are written in it: change to 8294 and 8293
cd sim && bash all.sh                             # the simulation; table.py base c2 c6
cd /home/user/wt/rewards-years/backend && taskset -c 2,3 ../.venv/bin/python -m pytest -q tests/test_border_long_term.py tests/test_profile_borders.py
cd /home/user/wt/rewards-years/frontend && taskset -c 2,3 npx vitest run src/ProfileBorderPicker.test.tsx src/SharedCollectionDialog.test.tsx && npm run build
```

Stop servers with `kill $(pgrep -P $(cat serve-8293.pid)) $(cat serve-8293.pid)`. Password for sample accounts: see the brief.

## Decisions to carry into the report

- Autumn asks for **24 training days from March to May**, first in 2027 (offered from 30 January 2027); Autumn 2026 is never listed. Summer stays out: it was removed on purpose (a0717a38).
- Old Guard: castle keep and white plume, so it no longer reads as Veteran. Moonshot: rocket and icy sides, so it doesn't read as Million Kilo Club. Seasons: one coloured arc per season trained. Versions compared: `rewards-years/art/o1.png` to `o5.png`, `final.png`.
- Requirements of existing borders are unchanged in C6; Four Seasons becomes tier I of a family and gets the "I" banner and dark separators in its ring.
- C2 is finished apart from step 1; its pictures at 440x956 light and 390x844 dark are retaken with the final build.

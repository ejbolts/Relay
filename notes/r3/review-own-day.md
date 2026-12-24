# Review: D1, today is the member's own day (`feature/members-own-day`, fde50f59, from 6b2d36a1)

**Verdict: merge after fixes.** One must-fix, two should-fixes, each a line or two. 24 Dec, 16:53 UTC.

## Must-fix
**M1. Stopping a challenge on the device in the earlier day takes away a badge already earned.**
- Reproduce: start There and Back, log 3.1 km in 20 min on 25 Dec: tier I is earned and Stop is refused there (409). On a device in 24 Dec the card says "Earned 25 Dec 2026 · 8 days left" and offers **Stop challenge**. Stop = 200 and the badge is gone on every device.
- Cause: `stop_challenge` (`backend/app/profile_badges.py:905`) looks for a reached tier only up to the device's own day. New: in `develop` all devices share one day.
- Who: the native app sends no day, so on a UTC server it is that device every morning in Brisbane.
- Fix I tried: load that history to `latest_day()`. Stop is then refused. Also counting `tiers_reached` that way would hide the button.
- Pictures: `/tmp/relay-review/review-own-day/earlier-stop-ask.png`, `earlier-stopped.png`.

## Should-fix
**S1. No warning before losing an award of the later day.** Seven days in a row up to 25 Dec earn Seven Straight. A device in 24 Dec deletes the 22 Dec workout: `border-impact` lists nothing, the delete goes through and the worn border is gone. On the 25 Dec device the warning lists it. `border_impact` (`backend/app/border_impact.py:158`) looks at the later day only when the deleted workout itself is dated later. The builder's report says the warning covers this case. Fix I tried: `today = today or latest_day()`.

**S2. A friend one day ahead sees a live streak as 0.** Owner trained the last three days, not yet today. Reader on the owner's day: 3. Reader a day ahead: 0 (`shared_consistency`, `backend/app/sharing.py:1155`). Without the header (as in `develop`): 3. Suggestion, not tried: count it as alive when the last training is no older than the day before the earlier of the reader's and the server's day.

## Merge with #713
- No text conflict, but `replace_workout` keeps `date.today()`. Until that changes, a typo in a later-dated workout is saved without the question on every device tried, the one in the later day too.
- The agreed line, `max(member_today(), min(workout.workout_date, latest_day()))`, works: devices in 25, 24, 23 Dec and without a header are all asked (409), asking changes nothing, a note alone saves, "save anyway" works. Both changes' own tests pass on the merge (64). (The builder's report names `member_today()` alone; by reading, that wouldn't ask on the earlier device.)
- It leaves S1 open for edits: moving an older day away on the earlier device costs Seven Strong without the question. **`today = latest_day()` covers both.** With it, and the two fixes above, the edit is asked about on all three devices and the same 64 tests pass.

## Optional
- A challenge started on the later day shows "8 days left" of 7 on the earlier device.
- The clip upload (`frontend/src/api.ts:1830`) sends no day; nothing behind it seems to use one.

## Tested and fine
- **Awards, two devices:** 14 days of the same training on two accounts, one always in the later day, one read from three devices in three days in random order (3 seeds): same awards, same dates, none removed and added again. Sample histories, 70 pairs of days: no award missing a day later, apart from two drops my replay caused itself (it knows entries saved later).
- **New Year 2027** earned 12 Jan: kept, dated 12 Jan and wearable on devices in 11 and 10 Jan and without a header.
- **Server clock** 12 hours behind and 14 ahead: `test_member_day.py` passes, as on UTC (31 each).
- **Caches:** the day is in the read key and in the award history key. Reads are `private, no-cache`, so the browser always asks again. The service worker never stores `/api`; no answers are prepared in the background.
- **Browsers** in two time zones: every `/api` request seen carried the right day.
- **Changed places:** none wrong, none forgotten (searched for `utcnow`, SQL date functions, bare `date.today`). Same origin, no CORS.
- **Cost:** 2.6 us per request. While a stored award is earned only by the later day, the device behind pays two extra history loads per uncached read: collection of sample-heavy 370 -> 851 ms CPU.

## Not tested (read only)
Queued offline writes sent the next day (they keep their own date and carry the day of sending); reminders and auto-save; the native app; midnight passing in an open app.

## Notes
- I started one browser run with 1,700 MB free, under the 3,000 MB rule. No failure seen.
- Test files: `/tmp/relay-review/review-own-day/tests/`. The branch is unchanged.

# Second look (2b4a2f1e, stacked on #713), 24 Dec 17:24 UTC

**Verdict: merge, after #713.** The must-fix and both should-fixes above are fixed.

- **Diff:** compared with a plain merge of fde50f59 and #713, only the four places plus tests and the reference changed. `latest_day()` is used in `replace_workout`, `border_impact` and `stop_challenge`; `tiers_reached` follows it, so Stop is no longer offered either.
- **My attack tests:** Stop on the earlier device 409, badge kept. The delete warning lists Seven Strong on all three devices, for the older workout too. A friend a day ahead sees streak 3. A later-dated workout with a typo is asked about on 25, 24, 23 Dec and without a header; moving an older day away is asked about on 25, 24 Dec and without a header.
- **Both changes' own tests on this head:** 75 pass (`test_member_day`, `test_edit_impact`, `test_border_impact`).
- **Running app** (my own build of this head, server in UTC on 24 Dec):
  - Phone in Auckland on 25 Dec, sample-heavy with heart rate zones set: a 40-minute session logged with the form takes "Cardio this week" from 39 to 79 min and Zone 2 from 0 to 40 of 150. Asked for 24 Dec, the server gives Zone 2 as 0. Picture: `/tmp/relay-review/review-own-day/second-week-strip.png`.
  - Browser in 24 Dec: no Stop challenge on There and Back; sent anyway, 409 and the badge stays. Picture: `second-earlier-badge.png`.
- **New, optional:** a workout dated tomorrow with today still open cuts a friend's live streak on the shared profile: trained 21-23 Dec, one dated 25 Dec, shown on 24 Dec as 1; the rule before (days up to today) gives 3 by reading. `shared_consistency` (`backend/app/sharing.py:1159`) starts at the latest dated day. It needs a workout dated ahead, so it can wait.
- **By design:** a reader a day behind sees a streak that ended yesterday for up to a day longer.
- **To do before a PR:** `frontend/dist` in the branch's worktree is from 11:19, before #713 was merged; rebuild it before taking pictures there.

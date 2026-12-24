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

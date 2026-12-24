# D1 · The day is the member's

**Status, 24 Dec 17:15 UTC: review fixes done and pushed.**
- **Done:** the three review fixes, each with a test that failed first; stacked on #713 with its line changed; related tests, `ruff`, TypeScript check, merge check, PR text.
- **Left:** nothing that must be done. Useful: one look at the running app after the fixes.
- **Do not trust as current:** the running-app results, pictures, sample-account comparison, deliberate faults and seven-branch trial merge below. They are from fde50f59, before the fixes and before #713 was merged in.

**Merge #713 first.** This branch is stacked on it (`feature/warn-before-reward-loss`, e54f1087) and already holds the one line that must change there, so nothing has to be edited by hand. The merge had no conflicts. Open the pull request against #713's branch, and set it to `develop` once #713 is in.

Branch `feature/members-own-day`, worktree `/home/user/wt/own-day`, head 2b4a2f1e. No PR opened. Scripts in `/tmp/relay-review/own-day/`, pictures in `/tmp/relay-review/media/own-day/`.

## After the review (`review-own-day.md`)
My first report was wrong on one point: it said the delete warning covers awards of a later day. It did so only when the deleted workout itself was dated later.

| Finding | Before | Now |
| --- | --- | --- |
| M1: Stop challenge on the device in the earlier day | removed the badge already earned | refused, and the app no longer offers it: the card shows the tier as reached |
| S1: deleting an older workout that a later-day award needs | no warning | the warning lists it (`today or latest_day()`) |
| S2: a friend in another day | a live streak of 3 showed as 0 a day ahead; 5 showed as 3 or 4 on the same day or behind | the owner's streak in each case tested |
| #713, editing on the device in the earlier day | saved without asking | asks, for the later-dated workout and for an older one (`today = latest_day()`) |

- Each fix has a test that failed on the old code first (8 cases). With `member_today()` in #713's line its test fails, with `latest_day()` it passes.
- One of my own tests had asserted the wrong streak (0 for a reader a day behind). It now checks the count of training days there, and new tests cover the streak.
- **Same pattern elsewhere:** I checked every other use of "today" that refuses or removes something. Wearing a border, pinning a badge and starting a challenge already go through the award rule. An event border can't be earned before the earlier device's day has reached the event: each needs at least 12 days. Blocks and fresh starts refuse only a date that is still ahead on that device. No further change.

## Design
- **Header.** The web app sends its local date in `X-Relay-Day` with every API call, from `withClientVersion`, where `X-Relay-Version` is added.
- **Server.** `backend/app/member_day.py`: a middleware keeps that date for the one request, and `member_today()` replaces `date.today()`. A date is believed only within one day of the server's date in **UTC**; no place on earth is further off. Anything else gets the server's own day, as before.
- **Awards.** Two devices can now be in two days. The earlier one would have deleted a border earned "tomorrow", and it would have been celebrated twice. So an award is taken back only if training up to the latest day anywhere (UTC + 1) doesn't earn it either. That second look runs only when something would be removed.

### Whose day, use by use (52 uses changed)
| Where | Whose |
| --- | --- |
| Cardio page, zone goals, dashboard, split, muscle volume, block summary, exercise library, partial sets, CSV names, "Yesterday" on a cardio screenshot | the member's |
| Blocks and fresh starts "not in the future" | the member's. A block begun on another device's later day can still be renamed |
| Borders, badges, collection, challenges, unlock popups | the member's, plus the award rule above |
| Before something is taken away: delete warning, edit question (#713), stopping a challenge | the latest day anywhere |
| Friends' pages, lift comparison | the **reader's**, like the rest of the reader's screen. The streak also counts the owner's later day, and lasts until its last chance is over for reader and server |
| Read cache labels, award history cache | the member's: the day is part of the key |
| Auto-saves, reminders, start-up | the server's: there is no request |
| `app_notices.py` (one `date.today()` left on purpose) | the server's: it checks a phone clock against the server, with two days of slack |
| Sign-in, presence, saved-at times | moments, not days: unchanged |

### What could go wrong
- **Wrong phone clock:** more than a day off is ignored. One day off is believed; the training it counts is real, so nothing is lost.
- **Across the date line, or two devices in two zones:** training dated "tomorrow" waits for its day in weekly numbers. Awards, blocks and challenges stay.
- **Old app, new server:** no header, so as today. **New app, old server:** the header is ignored.

## Results
Measured before the review fixes, except where a line says otherwise.

**Running app** (390x844, phone in Auckland on 25 Dec, server in UTC on 24 Dec, a 40-minute zone 2 run logged this morning; `shots.mjs`)
| | Base | Branch |
| --- | --- | --- |
| Zone 2 on Cardio trend | 23 of 150 min; the run is missing | 63 of 150 min |
| Weekly total on the same page | 63 min | 63 min |
| Start a block today | refused: "The start date cannot be in the future." | started |
| Border from this morning's run | no popup seen | shown at once |

Every call the app made through its API code carried the date. Profile photos (loaded by the browser as images) and the health check do not; neither depends on the day.

**Sample accounts** (`same.py`, `diff.py`: new, heavy, edge, admin; ten reads each, fresh copies): same answers as base with no header and with today's. The only differences were random record ids, and friend rows showing the run I had logged on the branch's copy. Borders, badges and their dates equal base on yesterday, today and tomorrow (heavy 34 borders and 4 badges, edge 26 and 6).

**Finding F1's test** (`s2/reliable/tests/test_tz.py`, server a day behind, header added to its requests): base 4 of 6 fail, branch 6 of 6 pass.

**Tests**
- **After the fixes, on the stacked branch:** `test_member_day` 42, `test_sharing` 26, `test_border_impact` 21, `test_edit_impact` 12, `test_one_moment_reads` 21 and `test_conditional_sharing` 4 pass, and `ruff` and the TypeScript check pass. `test_profile_badges` (28) passed with the fixes just before stacking.
- `test_member_day.py` is new: 31 passed before the review, 42 now. `clientVersion.test.ts` is new; with nine related frontend files, 100 pass.
- Related backend files: 39 pass on the final code, among them borders (38 tests), badges (28), sharing (26), tracker (39), read cache (20), unlocks, border impact, training blocks, cardio and auto-save.
- The tests notice each fault I put in on purpose: no award rule (6 fail), no day in the cache key (5), header ignored (15), any date believed (3), a later block can't be renamed (1). Without a fault all 31 pass.
- `ruff`, `eslint`, `prettier` on changed files and `npm run build` (with types) pass. `mobile/PARITY.md` fails prettier on develop too (table padding). No full suite was run.
- Cost: about 2 microseconds per request (micro-benchmark on the busy machine).
- **Changed tests:** `test_read_cache.py` and `test_workout_reminders.py` patched `date.today` in a module; they now patch `member_today` there and check the same things.

## Merging
Checked at 17:11 UTC, stacked on #713, against origin's heads. `git merge-tree` finds one conflict: `popups-wait-for-home` in `UnlockSpotlight.tsx`. It is between that branch and #713, with or without this one. Three old branches (`lock-body-sex-inline-measurements`, `trash-icon-only-delete`, `workout-save-notes-button`) conflict with develop itself, so I could not check them.

**Server-day uses the other branches add:** only #713's, and it is changed here. #691, #708, #709, `own-comments-visible`, `no-half-saves` and `finish-keeps-other-device` add none. (The old `lock-body-sex-…` adds one in `profile_borders.py`.)
- **`records-assisted-bodyweight` (be474591):** adds `today = date.today()` in `derived_data.py:85`. It runs at start-up, where `member_today()` is the same day. Whoever merges second writes `member_today()`; until then `test_every_day_on_the_server_goes_through_here` fails.
- **`no-half-saves`:** an auto-save has no request, so it goes by the server's day. The award rule keeps it from taking back what the member earned in a later day.
- **`unchanged-stays-on-phone` (B5):** its test helper `tomorrow()` must change one line: `monkeypatch.setattr(read_cache, "member_today", Later.today)`.
- **Threads:** the day follows a request into Starlette's thread pool. No branch answers a request on a thread of its own.
- **Trial merge before the review fixes** with #713, #691, #708, #709, `own-comments-visible`, `no-half-saves` and `finish-keeps-other-device` together: 15 test files, all passing in the end. Three of #691's import tests failed at first: two on 20-second limits under load (they passed when run again), one on an old test that #691's 916735cc corrects. B5 with its changed line: its 20 tests pass.

## What a reviewer should attack
1. `still_earned` in `profile_borders.py` and the same rule in `sync_badges`: can an award stay that should go, or go and come back?
2. Any answer kept without the day in its key.
3. A friend's page when reader and friend are in different days.

## Known gaps
- The native app and older releases send no date, so they get the server's day. Until then set `TZ` on the server (`deploy/env.production.example`). The native app needs one header in `mobile/src/data/api.ts`; I left `mobile/` source alone as told and recorded it in `mobile/PARITY.md`.
- The server does not know which day a friend is in. A friend who is behind both the reader and the server (New York, read from London in the morning) can still show 0 until they train, as on develop. A streak that has ended can show for up to a day longer to a reader who is behind the server.
- While an award is earned only by the later day, the device behind loads the history again on each uncached read (reviewer, sample-heavy collection: 370 to 851 ms CPU). That lasts until its own midnight. A challenge started on the later day shows "8 days left" of 7 there.

## PR text
**Title:** Count days where the member is, not where the server is

**Merge after #713.** This branch contains #713 and the one line that has to change in it. Nothing to edit by hand.

**What changed and why**
Relay worked out "today" from the server's clock. On a server in UTC, a morning workout in Brisbane or Auckland was dated "tomorrow". It did not count towards awards or zone goals until later that day, and a training block could not start "today".
The app now sends its own date with each request, and the server counts days, weeks and awards from it. A date more than a day from the server's is ignored. If two of your devices are in different days, neither takes away an award the other has earned just by being opened or by stopping a challenge, and you are warned before a delete or an edit that would cost one. A friend who is a day ahead of you sees your streak as it is.

Pictures, before and after: `flows-cardio-trend-{before,after}-390x844.png` (zone 2 goes from 23 to 63 min), `flows-block-today-{before,after}-390x844.png` (refused, then started).

**How it was verified and how to try it**
New tests cover early mornings, New Year, wrong clocks, two devices in two days, friends in another day, and cached answers. The morning steps were run in the app before and after with sample data; the later review fixes are covered by tests only.
To try it: run the server with `TZ=UTC`, set the browser's time zone to one where it is already tomorrow, log a cardio session for today and open Cardio trend. Then start a training block with "Today".

**Risks**
Awards are the sensitive part: they are still taken back when the training is deleted, but no longer because a device is in an earlier day. No migration. Older apps send no date and work as before.

**Android and iOS**
Suggestion, not tested on Android/iOS: send the same header from `mobile/src/data/api.ts`. Until then the app uses the server's day; setting the server's `TZ` helps when most members live in one time zone.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

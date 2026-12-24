# D1 · The day is the member's

**Status, 24 Dec 15:45 UTC: resumed.** Done: borders, badges, sharing and read cache tests on the final code; merges with all open branches checked. Left: the rest of the nine files, the `rename-refused` fault, trial-merge tests, this report. Everything runs from `<scratchpad>/own-day/` (`g.sh`, `chain.sh`, logs `n*.log`, `fault.log`, `t*.log`).

Branch `feature/members-own-day`, worktree `/home/user/wt/own-day`, base `origin/develop` 6b2d36a1, head fde50f59, pushed. No PR opened. Scripts in `/tmp/relay-review/own-day/`, pictures in `/tmp/relay-review/media/own-day/`.

## Design
- **Header.** The web app sends its local date in `X-Relay-Day` with every API call, from `withClientVersion`, where `X-Relay-Version` is added.
- **Server.** `backend/app/member_day.py`: a middleware keeps that date for the one request, and `member_today()` replaces `date.today()`. A date is believed only within one day of the server's date in **UTC**; no place on earth is further off. Anything else gets the server's own day, as before.
- **Awards.** Two devices can now be in two days. The earlier one would have deleted a border earned "tomorrow", and it would have been celebrated twice. So an award is taken back only if training up to the latest day anywhere (UTC + 1) doesn't earn it either. That second look runs only when something would be removed.

### Whose day, use by use (52 uses changed)
| Where | Whose |
| --- | --- |
| Cardio page, zone goals, dashboard, split, muscle volume, block summary, exercise library, partial sets, CSV names, "Yesterday" on a cardio screenshot | the member's |
| Blocks and fresh starts "not in the future" | the member's. A block begun on another device's later day can still be renamed |
| Borders, badges, collection, challenges, unlock popups, delete warning | the member's, plus the award rule above |
| Friends' pages, lift comparison | the **reader's**, like the rest of the reader's screen |
| Read cache labels, award history cache | the member's: the day is part of the key |
| Auto-saves, reminders, start-up | the server's: there is no request |
| `app_notices.py` (one `date.today()` left on purpose) | the server's: it checks a phone clock against the server, with two days of slack |
| Sign-in, presence, saved-at times | moments, not days: unchanged |

### What could go wrong
- **Wrong phone clock:** more than a day off is ignored. One day off is believed; the training it counts is real, so nothing is lost.
- **Across the date line, or two devices in two zones:** training dated "tomorrow" waits for its day in weekly numbers. Awards, blocks and challenges stay.
- **Old app, new server:** no header, so as today. **New app, old server:** the header is ignored.

## Results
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
- `test_member_day.py` is new: 31 pass. `clientVersion.test.ts` is new; with nine related frontend files, 100 pass.
- Related backend files: 39 pass on the final code, among them borders (38 tests), badges (28), sharing (26), tracker (39), read cache (20), unlocks, border impact, training blocks, cardio and auto-save.
- The tests notice each fault I put in on purpose: no award rule (6 fail), no day in the cache key (5), header ignored (15), any date believed (3), a later block can't be renamed (1). Without a fault all 31 pass.
- `ruff`, `eslint`, `prettier` on changed files and `npm run build` (with types) pass. `mobile/PARITY.md` fails prettier on develop too (table padding). No full suite was run.
- Cost: about 2 microseconds per request (micro-benchmark on the busy machine).

**Changed tests:** `test_read_cache.py` and `test_workout_reminders.py` patched `date.today` in a module; they now patch `member_today` there and check the same things.

## Merging
Checked at @@TIME@@ against origin's heads. `git merge-tree` finds no conflict with any open branch, and `ruff` passes on each merged backend. Three old branches (`lock-body-sex-inline-measurements`, `trash-icon-only-delete`, `workout-save-notes-button`) conflict with develop itself, so I could not check them.

**Server-day uses the other branches add:** one, in C10 (`warn-before-reward-loss`, @@C10@@), `backend/app/tracker.py`, `replace_workout`: `today = date.today()`. Whoever merges second must make it `member_today()`; `test_every_day_on_the_server_goes_through_here` fails until then. #691, #708, #709, `own-comments-visible`, `no-half-saves` and `finish-keeps-other-device` add none. (The old `lock-body-sex-…` adds one in `profile_borders.py`.)
- **`no-half-saves`:** an auto-save has no request, so it goes by the server's day. The award rule keeps it from taking back what the member earned in a later day.
- **`unchanged-stays-on-phone` (B5):** its test helper `tomorrow()` must change one line: `monkeypatch.setattr(read_cache, "member_today", Later.today)`.
- **Threads:** the day follows a request into Starlette's thread pool. No branch answers a request on a thread of its own.
- **Trial merge** of this branch with C10, #691, #708, #709, `own-comments-visible`, `no-half-saves` and `finish-keeps-other-device` together, with that one line changed: @@TRIAL@@

## What a reviewer should attack
1. `still_earned` in `profile_borders.py` and the same rule in `sync_badges`: can an award stay that should go, or go and come back?
2. Any answer kept without the day in its key.
3. A friend's page when reader and friend are in different days.

## Known gaps
- The native app and older releases send no date, so they get the server's day. Until then set `TZ` on the server (`deploy/env.production.example`). The native app needs one header in `mobile/src/data/api.ts`; I left `mobile/` source alone as told and recorded it in `mobile/PARITY.md`.
- With C10: on a device in the earlier day, editing a workout dated the later day can cost an award without the new question. Rare, and the delete warning does cover this case.

## PR text
**Title:** Count days where the member is, not where the server is

**What changed and why**
Relay worked out "today" from the server's clock. On a server in UTC, a morning workout in Brisbane or Auckland was dated "tomorrow". It did not count towards awards or zone goals until later that day, and a training block could not start "today".
The app now sends its own date with each request, and the server counts days, weeks and awards from it. A date more than a day from the server's is ignored. If two of your devices are in different days, neither takes away an award the other has earned.

Pictures, before and after: `flows-cardio-trend-{before,after}-390x844.png` (zone 2 goes from 23 to 63 min), `flows-block-today-{before,after}-390x844.png` (refused, then started).

**How it was verified and how to try it**
New tests cover early mornings, New Year, wrong clocks, two devices in two days, and cached answers. The same steps were run in the app before and after with sample data.
To try it: run the server with `TZ=UTC`, set the browser's time zone to one where it is already tomorrow, log a cardio session for today and open Cardio trend. Then start a training block with "Today".

**Risks**
Awards are the sensitive part: they are still taken back when the training is deleted, but no longer because a device is in an earlier day. No migration. Older apps send no date and work as before.

**Android and iOS**
Suggestion, not tested on Android/iOS: send the same header from `mobile/src/data/api.ts`. Until then the app uses the server's day; setting the server's `TZ` helps when most members live in one time zone.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

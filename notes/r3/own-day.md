# D1 · The day is the member's

**Status, 24 Dec 12:10 UTC: paused for the usage limit. Built, documented and pushed; not ready to merge, because the main award tests have not run on it yet.**
- **Done:** code, new tests, docs, release note, before and after in the running app, sample accounts compared, 30 related backend files, frontend checks and build.
- **Left, in this order:** (1) one at a time: `test_profile_borders`, `test_profile_badges`, `test_sharing`, `test_tracker`, `test_read_cache`, `test_workout_reminders`, `test_lift_comparison`, `test_route_startup`, `test_workout_auto_save`; (2) the last deliberate fault, `rename-refused`; (3) tests of the trial merges with C10 and B5; (4) `mt.sh` once more, then update this report.
- **How to go on:** scripts are in `/tmp/relay-review/own-day/scripts/`. `bash bt.sh <log> <test files without .py>` runs (1) and waits for memory. The other scripts use `<scratchpad>/own-day/` (`mut`, `c10`, `b5`; both merges resolved there, B5's not committed); if it is gone, rebuild from "Merging" below. Use an own folder: the scratchpad is shared by all agents.
- Nothing of mine is running; ports 8367 and 8368 are free.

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
- Related backend files, one at a time: 30 files pass, among them unlocks, unlock dates, collection, border impact, history cache, conditional reads, training blocks, cardio zones and energy, splits, routines and cardio screenshots. **Not run yet:** the nine files under "Left".
- The tests notice each fault I put in on purpose: no award rule (6 fail), no day in the cache key (5), header ignored (15), any date believed (3); without a fault all 31 pass. The fifth, refusing to rename a later block, has not finished.
- `ruff`, `eslint`, `prettier` on changed files and `npm run build` (with types) pass. `mobile/PARITY.md` fails prettier on develop too (table padding). No full suite was run.
- Cost: about 2 microseconds per request (micro-benchmark on the busy machine).

**Changed tests:** `test_read_cache.py` and `test_workout_reminders.py` patched `date.today` in a module; they now patch `member_today` there and check the same things. Their last run started before my final edits, so both are under "Left".

## Merging
`git merge-tree` against every open feature branch: one conflict. Three old branches (`lock-body-sex-inline-measurements`, `trash-icon-only-delete`, `workout-save-notes-button`) conflict with develop itself, so I could not check them.
- **C10 `warn-before-reward-loss`:** in `border_impact.py` keep both import lines. In `reconcile_profile_awards` keep C10's `history = history or …` with `today = member_today()`. Its new `today = date.today()` in `tracker.py` must become `member_today()`, or my "no `date.today()`" test fails. Its warning stays right on a device in the earlier day: an award missing before and after the edit is not counted as lost.
- **B5 `unchanged-stays-on-phone`:** merges cleanly, but `tomorrow()` in `test_unchanged_answers.py` must patch `member_today` instead of `date`: `monkeypatch.setattr(read_cache, "member_today", Later.today)`.
- I made both trial merges with exactly these changes. On C10's, `ruff` passes; the tests of both have **not run yet**.

## What a reviewer should attack
1. `still_earned` in `profile_borders.py` and the same rule in `sync_badges`: can an award stay that should go, or go and come back?
2. Any answer kept without the day in its key.
3. A friend's page when reader and friend are in different days.

## Known gaps
- The native app and older releases send no date, so they get the server's day. Until then set `TZ` on the server (`deploy/env.production.example`). The native app needs one header in `mobile/src/data/api.ts`; I left `mobile/` source alone as told and recorded it in `mobile/PARITY.md`.
- With C10: moving a workout on a device in the earlier day may cost an award without a warning, if the workout is dated the later day. Rare; `max(member_today(), min(workout.workout_date, latest_day()))` would close it.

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

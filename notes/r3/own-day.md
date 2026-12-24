# D1. The day is the member's (feature/members-own-day)

## Design (24 Dec, before building)
**Header.** The app sends `X-Relay-Day: YYYY-MM-DD` (its own local date, `localDate()`) from `withClientVersion`, the one place that adds `X-Relay-Version`.
**Server.** New `backend/app/member_day.py`: a small ASGI middleware puts the day in a ContextVar for that request when it is a real date within one day of the server's **UTC** date
(local dates on earth are always UTC −1, 0 or +1, whatever the server's TZ). Anything else (missing, malformed, a phone clock that is days off) = the server's own `date.today()`, as now.
`member_today()` = that day, else the server's. Threads that answer a request inherit it; background work (auto-save, reminders, uploads, start-up) has no request, so it keeps the server's day.
**Why not only TZ on the server:** right for one country only; it stays the advice for apps that do not say their day (older ones, native), as a comment in `deploy/env.production.example`.

### Whose day, use by use (52 uses)
| Where | Whose |
| --- | --- |
| tracker.py: cardio page (4), zone 2 week, dashboard/split/muscle volume without `on_date` (6), block summary, exercise library, partial sets week (2), CSV file names (2) | the member's |
| training_blocks.py (3) "not in the future" | the member's; an existing block that starts tomorrow for this device can still be renamed |
| profile_borders (6), profile_badges (6), profile_collection (2), profile_unlocks (2), accounts (2), border_impact (1) | the member's, plus the rule below |
| sharing.py (7), lift_comparison (1) | the **reader's**: a friend's page counts "this week", "30 days", "today" as the rest of the reader's screen does. As now a streak has a day's slack |
| tracker_schemas, training_metrics (partial sets this week), routines (1), cardio_ocr ("Yesterday" on a screenshot), app_notices | the member's |
| tracker_seed (2) | the member's at sign-up, the server's at start-up |
| read_cache.read_key, profile_history_cache | the member's: the day is part of every ETag and key, so one day's answer is never given for another |
| `datetime.now(UTC)`/`utc_now` (sessions, presence, reminders, saved-at, archive names) | moments, not days: unchanged |
| "logged by the day after" and "2 days late" (borders, challenges) | from the saved moment in UTC with 1 to 2 days of slack: unchanged |

### The danger, and the rule for awards
Awards are worked out from training **up to today** and rows the sum no longer supports are deleted. Once two devices can be in two days (web says the 25th, the native app or a
friend's page in another country still the 24th), the earlier one would delete a border earned "tomorrow", unpin it, and it would be earned and celebrated again.
**Rule:** an award is only taken back when training up to the *latest day it is anywhere* (`latest_day()`, UTC + 1) does not support it either. That second look happens only
when something is about to be taken away, so normal reads cost the same. What stays is shown as earned on both devices. Deleting the training still takes it back, at once.
Delete warning (border_impact): a workout dated the later day counts, so the warning also appears on the earlier device.

### Cases thought through
- **Wrong clock:** more than a day off = ignored. One day off = accepted; an award earned that way stays (the training is there).
- **Date line / two time zones:** training dated "tomorrow" is not lost, it waits for its day in weekly numbers; awards, blocks, fresh starts and challenge runs stay.
- **Caches:** key and ETag hold the day; browser copies are revalidated each time; the web's in-memory cardio copy is already keyed by the day.
- **Old app, new server:** no header, as now. **New app, old server:** unknown header is ignored. No CORS (same origin); the service worker does not touch `/api`.
- **Midnight, New Year, daylight saving:** the day is read when the request is sent, from the phone's own calendar; no hour arithmetic on the server.

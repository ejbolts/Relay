# C2. Rewards that allow rest, illness and travel

Branch `feature/rewards-allow-rest`, folder `/home/user/wt/rest-rewards`, on top of `feature/faster-awards` (1abbea77 merged in).

## What changed

| Border | Before | Now |
| --- | --- | --- |
| Seven Straight, now **Seven Strong** (`seven-straight`) | 7 logged days in a row | 7 logged days within any three weeks |
| Locked In (`locked-in`) | 30 in a row | 30 within any 90 days |
| Hundred Days (`hundred-days`) | 100 in a row | 100 within any 200 days |
| Never Miss a Monday, now **Monday Club** (`monday-club`) | 12 Mondays in a row | 12 Mondays, up to two missed in any eight |
| Iron Habit (`iron-habit`) | 16 weeks of 4+ days in a row | 16 such weeks, up to two lighter in any eight |
| Iron Legion (`iron-legion`) | 26 weeks of 5+ days in a row | 26 such weeks, up to two lighter in any eight |
| Four Seasons (`four-seasons`) | 12 months of 4+ days in a row | 12 such months, up to two missed in any twelve |

Ids, art, rarity and every other border are the same. A weigh-in still counts as a logged day (dropping it would be stricter).

- **How time off is counted** (`backend/app/runs.py`, new, 40 lines): the eight weeks up to each counted week may hold two that don't count;
  a third ends the run. Only counted weeks add to the number. Same meaning as the weekly streak: `run_lengths` here and in
  `week_streak.py` on `feature/weekly-streak` gave the same answer for 56,334 random week patterns. Not imported, as asked. **Once both are
  merged, `week_streak.py` can use `runs.run_lengths(weeks, WEEKS_OFF)` and drop its own `run_lengths` and `weeks_missed`.**
- **Dates of what people hold** (`profile_borders.py`): a stored unlock is never touched. An account with no stored row (it never opened the
  collection) that met the first rule by 31 March 2027 gets the day of the **first** rule (`FIRST_RULE_BORDERS`, `FIRST_RULES_UNTIL`,
  `first_rule_date`). Anyone else gets the day today's rule was met. The old rule only runs when a row is missing.
- **Progress:** logged days show the best window up to today ("46 / 100 days"), weeks, Mondays and months the open run, with
  "Current" and "Best" beside it. Four Seasons had no such line and now has one.
- **Client:** the server's texts reach every client; the web only gained the unit "months", no single word left on a requirement's last line,
  and numbers held to their units (`holdUnits` in `awardPace.ts`). Removed: `longest_run`, `streak_runs`, `streak_details`, `longest_month_run`, `log_streak`.
- Release bullet "Time off" after "Badge progress". No PARITY line: the app shows the server's texts, nothing differs.
- **For REWARDS.md:** Autumn asks **24** training days (March to May). It comes with C6.

## Nobody loses anything: evidence

- `/tmp/relay-review/rest-rewards/holders/` (`gen.py`, `read.py`): 160 random accounts written **and read by the base code**, 85 of which had
  opened the collection and 75 never. Then read by this branch:

  | | Held before | Lost | Date changed | Taken off a photo |
  | --- | --- | --- | --- | --- |
  | Stored row, changed borders | 288 | 0 | 0 | 0 |
  | No row yet, changed borders | 266 | 0 | 0 | 0 |
  | All other borders | 1,597 | 0 | 0 | 0 |

  A second read, and a read one year later, kept every date. Newly earned: Hundred Days 88, Locked In 45, Monday Club 30, Iron Habit 29,
  Seven Strong 16, Iron Legion 8, Four Seasons 1.
- The 17 sample accounts, base and mine side by side: 0 lost, 0 dates changed, same worn border, badges and other borders identical.
- `test_border_time_off.py` (57 tests): for each of the seven a holder with a stored date, a holder without one, a new holder and someone one short;
  too much time off; dating after the cut-off; texts; the delete warning; 24 random histories against the first rules written out by hand.

## Checks

| Command | Result |
| --- | --- |
| pytest, 15 award files, after the merge | 220 passed |
| `ruff format --check backend`, `ruff check backend` | clean |
| vitest: streaks, picker, badges, dates, pace, spotlight, release | passed |
| `npx tsc -b`, eslint and prettier on changed files, `npm run build` | clean |
| mobile `npm run typecheck`; Jest collection, review, settings, award checks (7 suites, 76 tests) | clean, passed |
| `wrap-check.mjs --screens collection`, 6 widths, 4 accounts, against the baseline | **0 new**, 0 wider, 5 fixed |
| The changed borders' details at 23 sizes (all 14 devices, 320-440 by 10): regular and heavy light, new dark | nothing cut off, nothing sideways, no console error. Edge: checked at the six widths of the wrap check only (an unfinished workout's question covered the collection in this script) |
| The present web release (base build) shown the new answers | reads and fits, no error |

Cost (cpu ms, median of 9, taking turns with `feature/faster-awards`, timing lane, machine busy): heavy, unlock check 335 and mine 350,
collection after it 31 and 37, delete warning 577 and 660 (ranges overlap: 467-709, 470-748). Regular and edge: no difference (36 and 35).

Pictures: `/tmp/relay-review/media/rest-rewards/` (`collection-<hundred-days|monday-club|iron-habit|four-seasons>-<before|after>-…`, dark at 390).

## Good to know

- **Release day is quiet.** Only unlocks of the last 30 days are celebrated (existing rule), so older ones appear in the collection with their real
  date and no popup. In the 160 accounts one popup came up; none of the sample accounts got one.
- **A shown number can be lower than before for Four Seasons** (5 of 160 accounts): it used to show the best run ever, now the open one, with "Best 11 months"
  beside it. The same as the other streak borders always did.
- **A run can shrink without ending**, for example from 10 to 4 weeks when a third light week falls in the span. "Best" keeps the 10.
- **Oddity:** Locked In (tier II) can be earned without Seven Strong (tier I): six days on, fifteen off, five times over. Hundred Days always includes Locked In.
- **Rolling the server back** would delete the newly earned rows (the old code removes what its rule doesn't grant); going forward again earns them on the same days. Rows
  held before are safe either way.
- `FIRST_RULES_UNTIL` (31 March 2027) must not be before the day this is deployed. It is one constant.

## What a reviewer should attack

1. `first_rule_date` and the binary search in `sync_unlock_dates`: a holder without a row whose workouts were imported, backdated or deleted.
2. `run_details` and `window_details`: "Current" and "Streak ended" at the turn of a week, month and year; week start Sunday.
3. The delete warning (`border_impact.py`): a day inside a window that another day can replace must not warn.

## Not verified

- The native app itself (only its code, types and Jest). "Suggestion, not tested on Android/iOS": the longest new text has 84 characters, the longest today 92.

## Draft PR text

**What changed and why**
Seven borders asked for training or logging without a single gap, so one rest day, a cold or a holiday cost weeks or months of work. They now leave room: Seven Strong
(was Seven Straight) 7 logged days within three weeks, Locked In 30 within 90 days, Hundred Days 100 within 200 days; Monday Club (was Never Miss a Monday), Iron Habit and
Iron Legion allow up to two missed or lighter weeks in any eight, Four Seasons two months in any twelve.

**Earned borders are kept.** Requirements changed for: Seven Strong, Locked In, Hundred Days, Monday Club, Iron Habit, Iron Legion, Four Seasons. Every new rule is wider, so whoever met the
old one meets the new one. Stored unlocks and their dates are not touched. Holders who have not opened their collection since get the date the old rule gives. Tested per border with both kinds of holder.

**How it was verified and how to try it**
160 random accounts read by the old and the new code: none lost a border, none changed date. New tests per border. Open Profile > Collection > Consistency and look at Iron Habit or Monday Club: progress, "Current" and "Best"
follow the new rule.

**Risks**
Rolling the server back removes borders earned only under the new rules; they come back with the next update. Four Seasons now shows the open run instead of the best one, with the best beside it.

**Android and iOS**
Both show the server's texts, so older installs get the new names and requirements too. Not tested on a device.

Platforms: both (server rule; the web's Collection also keeps numbers with their units)

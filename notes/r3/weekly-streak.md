# C1 A streak that counts weeks: builder's report

Branch `feature/weekly-streak`, worktree `/home/user/wt/weekly-streak`, head `dd6882b2`, base `6b2d36a1` (develop). Four commits, not pushed. Working tree clean.

## What changed

- The server works out a streak in weeks (`backend/app/week_streak.py`) and adds an optional `week_streak {weeks, best, weeks_off, this_week}` to the dashboard and to a shared profile's `consistency`. `current_streak` and every other field are unchanged.
- One workout or cardio session trains a week; weigh-ins do not. Weeks use the account's own first day. The current week never ends a streak. Late logging can only lengthen it. Days up to tomorrow count.
- Web, Home's week card: counts on one line, "12-week streak" below it, from 2 weeks on. The title stays on one line at 320 to 440 px (on base it wraps at 360 and 390 for sample-heavy).
- Web, calendar and profiles (own and friends'): "Streak 12 weeks", or "Best streak 9 weeks" when none is open, or no tile at all.
- A finished workout still waiting to be sent counts once a week (`frontend/src/weekStreak.ts`).
- Older server or an older saved dashboard without the field: no streak is shown. A day count would change meaning a moment later.
- Docs: README, technical reference, release notes and `release.json`, and a bullet in `mobile/PARITY.md` under "Differences by design".

## One reading of the rule to confirm

"At most two in any eight weeks" is checked over the eight weeks **up to each trained week**. So "two weeks off, then ill five weeks later" keeps the streak, as in the challenger's table. A strict calendar window from the first missed week to the ill week holds three missed weeks and would end it. The C2 builder needs the same reading.

When a third missed week falls inside the window without being in a row, the streak drops to the part that still fits (for example 34 to 4), not to 0.

## Checks

Run on the final code unless noted.

| Check | Result |
| --- | --- |
| pytest: test_week_streak, test_sharing | 45 passed (on `dd6882b2`) |
| pytest, 8 related files (at the backend commit; backend unchanged since) | 68 passed |
| vitest, 15 changed or related files | 186 passed |
| `npx tsc -b`, eslint on touched files, `npm run build` | pass |
| prettier on touched files | pass, except `mobile/PARITY.md`, which fails on base too |
| `ruff format --check backend`, `ruff check backend` | pass |
| mobile `npm run typecheck` | pass |
| mobile Jest, home and profileStats | first run 63 of 64; see below |

**Mobile Jest failed once.** "while it loads, Up next keeps its shape, and opening moves on once Home has drawn" failed in the first run, with the machine's load average around 26 to 32. It then passed twice alone and in a full run of its file (50 of 50). No mobile source is changed, but Home there imports shared modules I touched. I could not run it on base (no `node_modules` there), so I have not shown that it also fails without this change. Watch Mobile checks.

## In the running app

- sample-heavy at 23 widths (320 to 440 in steps of 10, every size in the brief, 1440) on the final build: no wrapped title, no sideways scroll, no new console errors.
- sample-mwf and sample-ended at the same 23 widths, sample-new, sample-edge, sample-paused and dark mode at 3 to 5 widths: same result, but on the build before the last layout change to the week card's header. On the final build: sample-mwf and sample-ended at the three core sizes, and sample-regular in dark mode at 320, 360, 390 and 440.
- 200% text, final build, 320 to 440: the notes wrap or move below the title and stay inside the card. At 390 "12-week streak" takes two lines.
- Offline, final build: 3-week streak, 4 after finishing a workout offline, still 4 after a second, 4 from the server once sent, 4 after reopening.
- Field removed from the answers: no streak text anywhere. Dashboard held back: Home shows its loading state and no number.
- Friend's profile: "Streak 19 weeks" where the day streak is 1.
- sample-edge logs one 404 in the console, on base too.

## Performance

The dashboard gains no query (31 before and after). A profile's cold read gains one small query (own 25 to 26, friend 28 to 29). The rule takes 1.7 ms for a made-up history of 1,620 days over 270 weeks.

The machine was busy (load near 40), so small differences cannot be read from these. sample-heavy, cold, median ms, 15 reads a round:

| Read | Base, three rounds | After, three rounds |
| --- | --- | --- |
| Compact dashboard | 63.6, 135.7, 62.2 | 61.2, 143.6, 61.5 |
| Own profile | 109.7, 221.0, 103.7 | 101.4, 252.6, 103.0 |

An earlier set of two rounds gave 60.8 and 62.1 before, 65.3 and 93.0 after for the compact dashboard. The 93.0 did not come back in the calm rounds above.

## Known gaps

- Safari, iOS and Android are not tested; everything ran in Chromium.
- The native app still shows the day streak, so the two apps show different numbers (recorded in PARITY.md). `weekSummary` stays in `homeStats.ts` only for it.
- The week card's header is 11 px taller than on base when the old title fitted on one line (32 against 21 px). The height is fixed so that the card does not jump when the streak arrives.
- A workout finished offline and dated in an earlier week does not mend the streak until the server has it.
- At 200% text the day numbers in the week strip touch each other at 320 px. I did not change the strip, and did not compare it with base.

## Evidence

- `/tmp/relay-review/media/weekly-streak/`: before and after at 360x780, 390x844 and 440x956 for the week card, calendar and profile of sample-heavy, sample-mwf and sample-ended; a friend's profile (after only); `cards/` has dark, 200% and 320 px crops.
- Scripts and logs: `/tmp/relay-review/weekly-streak/` (`sweep3.log`, `sweep4.log`, `offline2.log`, `bench-*.log`, `bench2-*.log`).

## Draft of the PR text

**What changed and why.** The streak on Home and profiles counted days in a row, so a rest day ended it: someone training Monday, Wednesday and Friday always saw 1 day. It now counts weeks. One workout or cardio session keeps a week. A streak allows two weeks off in any eight, so a holiday or an illness pauses it. The server adds an optional `week_streak`; `current_streak` stays for installed apps.

**How it was verified and how to try it.** Rule, API and web tests (list above). Open Home with a sample account that trains three days a week: the week card shows "12-week streak", and its calendar side and the profile show "Streak 12 weeks". Finish a workout offline and the count goes up at most once a week.

**Risks.** People see a different number from yesterday's. The web shows no streak against a server without the field. One more small query on a profile's cold read.

**Android and iOS.** Suggestion, not tested on Android/iOS: show `week_streak` with the words from `frontend/src/weekStreak.ts` in place of the day streak.

**Platforms:** web (mobile gap recorded in mobile/PARITY.md)

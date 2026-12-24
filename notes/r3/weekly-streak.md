# C1 A streak that counts weeks: builder's report

Branch `feature/weekly-streak`, worktree `/home/user/wt/weekly-streak`, head `23348a5e`, base `6b2d36a1` (develop). Seven commits, pushed, no pull request opened. Working tree clean.

## What changed

- The server works out a streak in weeks (`backend/app/week_streak.py`) and adds an optional `week_streak {weeks, best, this_week}` to the dashboard and to a shared profile's `consistency`. `current_streak` and every other field are unchanged.
- One workout or cardio session trains a week; weigh-ins do not. Weeks use the account's own first day. The current week never ends a streak. Late logging can only lengthen it. Days up to tomorrow count.
- Web, Home's week card: counts on one line, "12-week streak" below it, from 2 weeks on. The title stays on one line at 320 to 440 px (on base it wraps at 360 and 390 for sample-heavy).
- Web, calendar and profiles (own and friends'): "Streak 12 weeks"; "Streak 5 weeks, Best 32" when an earlier streak was longer; "Best streak 9 weeks" when none is open; no tile for a new person.
- On Home's calendar and your own profile, a "?" beside the streak opens the rule: "A streak counts the weeks with a workout or cardio, and allows two weeks off in any eight."
- A finished workout still waiting to be sent counts once a week (`frontend/src/weekStreak.ts`).
- Older server or an older saved dashboard without the field: no streak is shown. A day count would change meaning a moment later.
- Docs: README, technical reference, release notes and `release.json`, and a bullet in `mobile/PARITY.md` under "Differences by design".

## How the rule is read

"At most two in any eight weeks" is checked over the eight weeks **up to each trained week** (accepted by the lead). So "two weeks off, then ill five weeks later" keeps the streak. When a third missed week falls inside the window without being in a row, the streak drops to the part that still fits, not to 0.

## Fixes after the review

1. A workout dated 0001-01-01 no longer stops Home or a profile on an account whose week starts on Sunday or Saturday. An API test covers three week starts, Home, the own profile and a friend's view. With the old line put back it fails with the review's `OverflowError`.
2. The release note says "On the web" and "a streak allows two weeks off in any eight". PARITY.md and the technical reference agree.
3. The best streak stays in sight beside a shorter one, and the rule is behind the "?". Two layouts were tried at 320, 360, 390 and 440 px. The other one, a line of text under the tiles, took two lines at 320 to 390 px and was always there, so the "?" was kept. The week card on Home is unchanged.
4. At 200% text the week card's notes move below the title whole.
5. `weeks_off` is gone from the API, types, tests and docs.
6. The PARITY.md bullet stays where it was and says "not in the app yet".

Left as the lead asked: the review's optional points 6 and 8.

## Checks

Run on the code after the review fixes. The two commits after that add one test and make the "?" tap area 44 px (it measured 42); neither changes how anything looks, and the app was not rebuilt for them.

| Check | Result |
| --- | --- |
| pytest: test_week_streak | 22 passed |
| pytest: test_sharing, test_conditional_dashboard, test_conditional_sharing, test_profile_cardio_pagination | 41 passed |
| vitest, 13 changed or related files | 165 passed |
| vitest, SharedProfileFilters with the new test | 45 passed |
| `npx tsc -b`, eslint and prettier on touched files, `npm run build` | pass (`mobile/PARITY.md` fails prettier on base too) |
| `ruff format --check backend`, `ruff check backend` | pass |
| mobile `npm run typecheck` | pass |
| mobile Jest, home and profileStats | 64 passed |

The one mobile Jest failure from the first round did not come back. The reviewer saw the same test fail on unmodified base with a cold cache.

## In the running app

All on the build with the review fixes, in Chromium.

- An account whose 32-week streak fell to 5 (sample-oneweek), at 23 widths (320 to 440 in steps of 10, every size in the brief, 1440): tiles in one row, no wrapped title, no sideways scroll, no console errors. Dark mode at 360, 390 and 440 too.
- sample-heavy (270 weeks) and sample-ended ("Best streak", the widest label) at 320 to 440: same result.
- 200% text at 320 to 440: the notes sit below the title, on one line each from 340 px up. The three tiles take two rows, or three at 320.
- Offline: 3-week streak, 4 after finishing a workout offline, still 4 after a second, after sending and after reopening.
- A friend's profile shows "Streak 19 weeks" and no "?".
- Wrapping check for Home and the profile (sample-regular, 6 widths): nothing new from this change. It lists one new item three times, "Lower" cut in the week strip at 320 px. Base measures the same today (26 of 27 px).
- Not repeated after the fixes: a server without the field, and sample-new, sample-edge and sample-paused. They passed before.

## Performance

Measured before the review fixes, which add no query.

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
- At 200% text the day numbers in the week strip touch each other on narrow phones. I did not change the strip, and did not compare it with base.
- The "?" was not tried with a keyboard or a screen reader. It is the app's existing help button, with its tap area enlarged to 44 px (measured on a small test page).

## Evidence

- `/tmp/relay-review/media/weekly-streak/`: before and after at 360x780, 390x844 and 440x956 for the week card, calendar and profile of sample-heavy, sample-mwf, sample-ended and sample-oneweek, all taken on 23 December. A friend's profile (after only). `cards/` has dark, 200% and 320 px crops and the open "?".
- For the pull request: `features-home-week-heavy-before-*` and `-after-*`; `features-home-calendar-mwf-before-*` and `-after-*`; `features-home-calendar-oneweek-after-390x844.png`; `features-friend-profile-after-390x844.png`; `features-profile-consistency-ended-after-390x844.png`.
- Scripts and logs: `/tmp/relay-review/weekly-streak/` (`sweep3.log`, `sweep4.log`, `offline2.log`, `bench-*.log`, `bench2-*.log`).

## Draft of the PR text

**What changed and why.** The streak on Home and profiles counted days in a row, so a rest day ended it: someone training Monday, Wednesday and Friday always saw 1 day. On the web it now counts weeks. One workout or cardio session keeps a week, and a streak allows two weeks off in any eight. When a streak is shorter than an earlier one, the calendar and profiles show the best beside it, and a "?" on your own screens gives the rule. The server adds an optional `week_streak`; `current_streak` stays for installed apps.

**How it was verified and how to try it.** Rule, API and web tests (list above). Open Home with a sample account that trains three days a week: the week card shows "12-week streak", and its calendar side and the profile show "Streak 12 weeks" with a "?" that explains it. Finish a workout offline and the count goes up at most once a week.

**Risks.** People see a different number from yesterday's, and a third week off within eight can take a long streak down to a short one. The web shows no streak against a server without the field. One more small query on a profile's cold read.

**Android and iOS.** Suggestion, not tested on Android/iOS: show `week_streak` with the words from `frontend/src/weekStreak.ts` in place of the day streak.

**Platforms:** web (mobile gap recorded in mobile/PARITY.md)

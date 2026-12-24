# Review of C2, rewards that allow rest (`feature/rewards-allow-rest`, 9d99803f)

## Verdict: merge after fixes

Two small text fixes. The rule that matters most holds: I could not take a border away, move a date, or unwear anything.

## Fix before merging

1. **Should-fix: numbers are split from their units in two of the four places that show the requirement.** `holdUnits` is used only in the own
   Collection. In a friend's Collection at 360 px: "or weigh-in on 100 / days within any / 200 days" and "days a week for 16 / weeks" (same at 344 and 320).
   Use it in `SharedCollectionDialog.tsx:164` and `:236`, `SharedBorderAvatar.tsx:61` and `UnlockSpotlight.tsx:211`.
   I saw the split in the friend's Collection only; the other two show the same raw text by reading the code.
2. **Should-fix: the release bullet promises too much.** "Rest days, illness and holidays no longer keep you from a border" is not true: a third week off in eight
   starts Iron Habit again, and the seasons did not change. Suggestion for `frontend/release.json` and `docs/RELEASE-NOTES.md`: "Seven borders now leave room for rest days,
   illness and holidays: Locked In, Hundred Days, Iron Habit, Iron Legion, Four Seasons, Seven Strong (was Seven Straight) and Monday Club (was Never Miss a Monday). You keep every border you have."

## Optional

- At 320 px one word is still alone on the last line of Seven Strong ("weeks") and Four Seasons ("twelve"). The report says none is. Joining the last two words in `holdUnits` would fix it.
- **Say in the PR:** tier dates can be out of order. `sample-heavy` now shows Hundred Days 10 Feb 2022 and Locked In 23 Jul 2022, because a held border keeps its date and a new one gets today's rule.
- **Owner question, not new:** weigh-ins alone still earn the first three. Hundred Days, an Epic, now takes 100 weigh-ins in 200 days instead of 100 in a row. That conflicts with rule 2 in `REWARDS.md`
  ("never rewards weighing in often"), and its sentence "also stop rewarding a weigh-in every day" is misleading. Leaving weigh-ins out would be stricter, so holders would need an exception.
- Working out the numbers costs about 5 ms more on a five-year account (below).

## The seven rules, for the pull request

| Border | Before | Now | Why old always implies new |
| --- | --- | --- | --- |
| Seven Strong (was Seven Straight) | 7 logged days in a row | 7 within any 21 days | 7 days in a row fit in 21 |
| Locked In | 30 in a row | 30 within any 90 days | 30 fit in 90 |
| Hundred Days | 100 in a row | 100 within any 200 days | 100 fit in 200 |
| Monday Club (was Never Miss a Monday) | 12 Mondays in a row | 12, up to two missed in any eight | see below |
| Iron Habit | 16 weeks of 4+ days in a row | 16 such weeks, up to two lighter in any eight | see below |
| Iron Legion | 26 weeks of 5+ days in a row | 26 such weeks, up to two lighter in any eight | see below |
| Four Seasons | 12 months of 4+ days in a row | 12 such months, up to two missed in any twelve | see below |

Runs: `run_lengths` moves the start of a run forward only while more than two are missed. Inside an unbroken run nothing is missed, so the start never passes its first week and the new length is
never shorter. Targets, training days per week or month, week start, late-entry and import rules are the same code. So no account can meet an old rule and not the new one.
The old rules are the same in the live 1.4.2 and in `develop`.

## What I tried to break

- **580 accounts of my own, written and stored by the base code** (290 opened, 290 never opened). For each border: exactly on target, one short, three over, an older near miss; ending today, yesterday, 30 and 31 days
  ago, across New Year, on 29 February, in 2019 and 2003; three week starts; workouts, cardio, weigh-ins and mixes; saved on time, late, in bulk, a day ahead or behind; future dates; imports that fill the gap or are everything.

  | Read by the branch | Changed borders held | All borders held | Lost | Date moved | Unworn (274) | Unpinned (67) |
  | --- | --- | --- | --- | --- | --- | --- |
  | Same day, opened | 390 | 919 | 0 | 0 | 0 | 0 |
  | Same day, never opened | 382 | 898 | 0 | 0 | - | - |
  | First read 400 days later, both groups | 772 | 1,817 | 0 | 0 | 0 | 0 |

- **Going on with 50 of them:** more training changed nothing held. In 196 deletes the warning named exactly what was lost every time (33 cost something), no kept date moved, and a worn border came off only when it was lost.
  Also done by hand in the browser: "You'll lose this border. Seven Strong", and that is what went.
- **Independent brute-force version of all seven rules** (840 checks): lengths, current and best run, dates, "ended" and the first-rule date all agree.
- **Tests fail without the change:** with the first-rule date switched off, the never-opened tests and the random histories fail. With narrower windows and one week off instead of two, the new-holder tests fail.
- Deleting and logging again, and restoring an archive, were read in the code, not run.

## Healthy and fair

No reward for skipping rest any more. In a five-year sketch with a two-week holiday each half year, three sessions a week earn Seven Strong, Locked In, Monday Club and Four Seasons; four a week also Hundred Days and
Iron Habit; five a week also Iron Legion. One extra sick week per half year only delays them. Skipping one session in ten as well makes Iron Habit (four a week) and Iron Legion (five) rare, which fits Epic and Legendary.
Seven Strong comes in the second or third week, right for Common. Locked In without Seven Strong takes one exact pattern; I built it and it shows correctly (second of three dots).

**Autumn is not in this branch.** The date text would read "Train on 24 days between 1 Mar and 31 May 2027", so what to do is clear anywhere. The name is wrong in the northern half (it is spring), as Winter already is. A name without a season avoids that. Decide in C6.

## Screens, apps, speed

- 320, 390 dark and 440: nothing cut off or sideways, no console errors, progress bars have a name and value ("Hundred Days progress, 46 / 100 days"). Popup, Collection, friend's view and warning use the same names and texts.
- **Existing problem, for its own task:** the details above the list do not scroll. From 150% text the list of borders is mostly or fully out of reach, on the base too. Longer texts make it slightly worse: Iron Legion at 150% went
  from 29-92 px of list to 0, and Iron Habit at 320x568 from 102 to 43.
- Under heavy load the Collection sometimes closed right after opening. In a repeat it failed to open on base and branch alike. Cause not looked into.
- **Installed apps:** no field is new; only comments change in `types.ts`. Four Seasons now has a run, in "months", which older apps show as sent ("1 months"). No file under `mobile/` changed. Not tested on Android/iOS.
- **Speed** (processor ms, median of 15, the first read of 3, timing lane, `feature/faster-awards` / this): five years: unlock check 305 / 285, collection after it 35 / 44, delete warning 686 / 600, first read ever 1,369 / 1,395, numbers alone 18 / 24.
  Three months: 26 / 24, 6 / 5, 53 / 42. Only the numbers and the collection after it are slower; the ranges of the rest overlap.
- **Checks:** six border and run test files (139 tests), no failure; mobile typecheck clean; my own web build gives the same files as the branch's `dist`. I did not run the web tests or lint; CI must.

## Pictures for the pull request

From `/tmp/relay-review/media/rest-rewards/`, sharp and with sample data only:

1. `collection-hundred-days-after-360x780.png`, `-390x844.png`, `-440x956.png` (main one, all three sizes)
2. `collection-hundred-days-before-390x844.png`
3. `collection-monday-club-after-390x844.png` (new name, current beside best)
4. `collection-four-seasons-after-dark-390x844.png`

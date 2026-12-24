**Merge #684, #696 and #700 first.** This branch contains their commits. The search reads everything from one moment of the database (#696), and a found session can be repeated (#700) with each set's own weight (#684). Planned as [C12 in the review's change list](https://github.com/ejbolts/Relay/blob/0e1ade515c4bd3edcbb6427d3bd62854048b479c/docs/reviews/2026-12-24-app-review/CHANGES.md#c12-search-past-sessions).

## What changed and why

A session from last spring could only be found by paging through the list. A search button now stands at the end of the first week's header in **Training > Sessions**. The list starts exactly where it did.

- **What is searched:** a workout's name and notes, its exercises (also by other names, so "military press" finds Overhead Press) and their notes. Case and accents do not matter: "ruckentag" finds "Rückentag".
- **Results:** newest first, ten to a page, with the matching words in bold and the piece of the note around them.
- **Opening one** shows its week with that session open, with the usual Export, Edit, Delete and Repeat workout. Back returns to the results where you left them.
- **Repeating a found session** starts it with every set as it was. While your newest training is still loading, its button says **Starting…**.
- **Typing never waits.** The search asks after a short pause, and a late answer to older words is dropped.
- **Offline** it searches the sessions saved on the phone and says so, then searches again by itself when the connection returns.

## Before and after

| Before | After: the button beside the first week |
| --- | --- |
| <img width="250" alt="Before: the session list with its pages" src="https://raw.githubusercontent.com/ejbolts/Relay/8a2f286ce301d307cbac39c7ce8f60db20d1bdf4/app-review-2026-12-24/search-sessions/before-list-390x844-light.jpg"> | <img width="250" alt="After: the same list with a search button" src="https://raw.githubusercontent.com/ejbolts/Relay/8a2f286ce301d307cbac39c7ce8f60db20d1bdf4/app-review-2026-12-24/search-sessions/after-1-list-390x844-light.jpg"> |

| Results for "shoulder" | One opened | Without a connection |
| --- | --- | --- |
| <img width="250" alt="20 sessions, matching words in bold" src="https://raw.githubusercontent.com/ejbolts/Relay/8a2f286ce301d307cbac39c7ce8f60db20d1bdf4/app-review-2026-12-24/search-sessions/after-3-results-390x844-light.jpg"> | <img width="250" alt="The session open in its week" src="https://raw.githubusercontent.com/ejbolts/Relay/8a2f286ce301d307cbac39c7ce8f60db20d1bdf4/app-review-2026-12-24/search-sessions/after-4-session-390x844-light.jpg"> | <img width="250" alt="Offline: only sessions saved on this device were searched" src="https://raw.githubusercontent.com/ejbolts/Relay/8a2f286ce301d307cbac39c7ce8f60db20d1bdf4/app-review-2026-12-24/search-sessions/after-6-offline-390x844-dark.jpg"> |

| 360 x 780 | 440 x 956 |
| --- | --- |
| <img width="250" alt="Results at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/8a2f286ce301d307cbac39c7ce8f60db20d1bdf4/app-review-2026-12-24/search-sessions/after-3-results-360x780-dark.jpg"> | <img width="250" alt="Results at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/8a2f286ce301d307cbac39c7ce8f60db20d1bdf4/app-review-2026-12-24/search-sessions/after-3-results-440x956-dark.jpg"> |

## How it was checked

- An independent reviewer compared 436 searches with a plain search over the raw data: no differences. Words planted in one account were never found by another account or by an administrator.
- The reviewer found two faults, both fixed with tests: Forward and then Back lost the search, and deleting the only result on the last page left an empty screen.
- A second review found two more, both fixed with tests that failed before. A search during an import or an edit on another device could end in an error, or show a match with nothing in it; it now reads everything from one moment. And a session from a week that was only partly loaded now opens without a connection too.
- Tried in the browser: a late answer, a server failure, going offline and coming back, keyboard use, deleting and Undo, light and dark, 320 to 440 pixels and a desktop size, and accounts with no, 43 and 1,652 workouts.
- A joint test searches for an old session, opens it, repeats it, ticks every set and finishes: all sets keep their own weight and reps, also when two of its exercises were merged later. It fails when any one of three rules from #684 and #700 is taken out.
- 17 new server tests, 50 new web tests, the related existing tests, types, lint and build.

**To try it:** Training > Sessions, scroll to the list, press the magnifier and type `shoulder` or part of a note. Open a result, then an exercise, then press Back twice.

## Risks

- The server reads the account's names and notes for each search. That took about 30 ms for 1,650 workouts, and 60 to 70 ms with several thousand notes. An account can search 120 times a minute.
- The rule exists twice, in Python and in TypeScript (for the offline search and the bold words). Both have tests for the same cases.
- The words are in the request's address, as in the existing people search, so a proxy that logs addresses would log them.
- An exercise that was renamed is found by its new name only. Cardio logged outside a workout is not searched.
- Nothing existing changed on the server, so older apps are unaffected.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ check that the phone's Back closes the session and then the search, that the keyboard opens with the field, and that its search key hides it.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

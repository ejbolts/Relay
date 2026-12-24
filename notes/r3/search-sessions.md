# C12: search past sessions

Branch `feature/search-sessions`, folder `/home/user/wt/search-sessions`, pushed (last commit d1fec8c5). Base `develop` 6b2d36a1. No migration, no new index,
no new package, nothing under `mobile/` but one line in PARITY.md.

## To decide or to know
1. **"In its place"** was read as: a result opens in its own week of the session list, inside the search screen, with the list's own cards (open, edit,
   export, delete, Undo). It does not jump to that page of the list behind it. Back returns to the results, with words and scroll position kept.
2. **Old exercise names cannot be found.** The app stores no name per logged exercise, so after a rename only the new name counts. Alternative
   names from the catalogue ("military press") are searched and shown as "Overhead Press (also …)".
3. **Not searched:** cardio logged outside a workout; workouts still waiting to sync (only the offline search sees them).
4. **An unnamed import** is found by its type ("Push"), the name the app shows, and not by the stored "Imported workout · date".
5. **A search takes about 30 ms on the server** for 1,652 workouts, not the "about 20" of the entry. Medians ran from 24 to 36 ms in the last runs, all on a busy
   machine (load 9 to 23); an earlier, faster run gave 20 to 24 ms. It is processor time, so other work on the machine still slows it.

## Draft PR text

**Title:** Search past sessions by name, exercise or note

### What changed and why
A session from last spring could only be found by paging through the list. A search button now stands at the end of the first week's header in
**Training > Sessions**. The list starts exactly where it did (header 43 px high before and after, at every width from 320 to 440 px).

- **What is searched:** the workout's name and notes, exercise names and their alternative names, exercise notes and set notes. Every word must be
  there: in the name and notes together, or together at one exercise. Case and accents do not matter ("ruckentag" finds "Rückentag"). `%`, `_` and
  `\` are ordinary characters. Two letters are enough; 100 is the longest.
- **Results:** ten to a page, newest first, in the short form of the session cards, with the matching words in bold and the piece of the note around them.
- **Opening one** shows its week with that session open. Back returns to the results; so does Back from the editor or an exercise page opened there.
- **Typing never waits.** The search asks after a pause of 250 ms, and the answer to older words is dropped.
- **Offline:** "Search needs a connection. Only sessions saved on this device since Thu 1 Oct 2026 were searched: 18 found." It searches again by
  itself when the connection returns. A failed search says so and offers **Try again**.
- **Server:** one new read, `GET /api/workout-search?q=…&page=…`, for the signed-in account only, at most 120 searches a minute.
- The matching rule for the app is in `frontend/src/workoutSearch.ts`, a pure module the native app can use.

### How it was verified, and how to try it
Try it with a sample account: Training > Sessions, scroll to the list, press the magnifier, type `shoulder` or part of a note. Open a result, press an
exercise, then Back twice.

- Backend: 15 new tests (another account's names and notes never appear, `%` `_` `\`, accents, paging, limits, sign-in needed, unnamed imports).
- Frontend: 32 new tests in four files (rule, screen, history entry, whole app with editor, exercise page, delete and Undo).
- Related existing tests, `tsc -b`, eslint, prettier, ruff and the production build pass. The full suites are left to CI.
- Driven in Chromium on isolated sample data: 24 steps, including a late answer, a server failure, offline and back, and keyboard focus.

### Risks
- The server reads the account's names and notes for each search. That took about 30 ms of processor time for 1,650 workouts and 3 to 11 ms for 43. It grows with the
  history; the pause before asking and the limit per minute hold it down.
- The rule exists twice, in Python and in TypeScript (offline search and bold words). Both have tests for the same cases, and the reference says to change them together.
- The searched words are in the request's address, as in the existing people search, so a proxy that logs addresses would log them.
- Additive only: older apps are unaffected. A new app on an older server would show the search's failure message.

### Android and iOS
Suggestion, not tested on Android/iOS: check that the phone's Back closes a session, then the search; that the keyboard opens with the field; and that the
keyboard's search key hides it.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

## Checks and results
| Check | Result |
| --- | --- |
| Server, processor time, medians per query in the timing lane | 1,652 workouts: 24 to 30 ms (load 23), 26 to 36 ms (last run, load 9), answers up to 7.6 kB. 43 workouts: 3 to 7 and 5 to 11 ms. The first search after a start takes 75 to 150 ms. One run read 43 to 58 ms, an earlier one 20 to 24 ms. The type rule for unnamed imports, added last, costs about 1 ms (old and new code in turns) |
| `backend/tests/test_workout_search.py` | 15 passed; ruff clean |
| workoutSearch 14, SessionSearch 10, useSessionSearch 3, AppSessionSearch 5, appStyles 4 | 36 passed on the last commit, with a longer time limit (20 s) because of the load |
| Related: AppBackNavigation, AppMachinePhotos, AppPastWorkoutEditing, SharedWorkoutHistory, workoutHistory, startupShell, two release files | passed, but **SharedWorkoutHistory "puts reaction and comment buttons…" failed twice at a machine load of about 25** (in the group run and in one of two runs alone). At load 9 it passed 3 of 3 here and 3 of 3 on the untouched build. It waits 1 s for a lazily loaded sheet that this change does not touch, so I take it for the load |
| `tsc -b`, eslint, prettier, build | passed |
| 24-step drive at 390x844 | all ok. Only one line of style (`text-wrap`) and one of documentation came after it. Console: only the failure and the lost connection that the drive causes itself |
| Head of the list, 320 to 440 px, 100% text | header 43 px everywhere. In the three weeks seen that span two months ("26 Oct – 1 Nov"), the summary takes two lines at 320 and 330, inside the same height |
| 200% text | everything readable. The first header is no taller than before for regular (139 / 111 / 86 px at 320 / 360 / 440, before 143 / 120 / 120); heavy, with longer numbers, has 139 at 360, not compared with the untouched build. **In the results the pager is wider than the screen at 320 to 350 px**, so the screen scrolls sideways by up to 19 px; it is the app's own pager, which does the same in the list. Left alone |
| Accounts | regular, heavy (1,324 results, last page, oldest session), edge (long names, lb), new (no sessions, so no button). edge has one missing picture (404), as on the untouched build |
| 320x568, 1440x900, light and dark, a page of weeks without sessions | looked at, fine |
| `wrap-check` for `sessions`, six widths, against a fresh run of the untouched build | **New 0, Fixed 0.** "At more widths": 4 lines, all one thing: in edge, "110 / sets" of a 26,412,586 lb week now also breaks at 344 and 360 (before: 320). The tool checks the list and its cards; the search screen itself was swept with my own script and the same rules |
| Merge check | clean with develop and every other feature branch (29 refs), `feature/no-false-empty` (B1) and `feature/repeat-workout` (C9) among them. `feature/app-review-working-notes` left out, it has the app's files deleted |

The new shared module only imports other shared modules. I did not run the mobile checks; CI does.

## Pictures: `/tmp/relay-review/media/search-sessions/`
Sizes 390x844 (light and dark), 360x780 and 440x956 (dark); same day and data. For the PR, in this order:
1. `before-list-390x844-light.png` and `after-1-list-390x844-light.png`
2. `after-3-results-390x844-light.png`, `after-4-session-390x844-light.png`
3. `after-6-offline-390x844-dark.png`

Also there: `after-2-open-…`, `after-5-nothing-…`.

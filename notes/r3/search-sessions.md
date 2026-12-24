# C12: search past sessions

Branch `feature/search-sessions`, folder `/home/user/wt/search-sessions`, pushed (last commit 3eacc0f2). Base `develop` 6b2d36a1 plus #684, #696 and #700 (**merge these three first**). No migration, no new index,
no new package, nothing under `mobile/` but one line in PARITY.md.

## Joined with #684 and #700
- Merged #684 (5285018d) and #700 (bfc7533c) without conflicts; commits b1b164ee, 51b8be9d, 3eacc0f2.
- **Joint test** `AppSearchRepeat.test.tsx` (the reviewer's, plus one of mine): search, open, repeat, tick, finish; every set as it was, with and without
  older history. The search's answer holds no sets; the rows come from the workout itself. While older history loads, the button in the search says "Starting…".
- **It fails without each of the three rules** (`search-sessions/mutate.log`): the repeated session's own sets (#700) 1 of 3, merged rows together (#700) 3 of 3, each set's own weight (#684) 2 of 3.
- Passed here: joint 3, app 34 (`AppSessionSearch`, `AppRepeatWorkout`, `AppRepTarget`), rules and search screen 254, backend 73 (search, one moment, baselines, merge); `tsc -b`, eslint, ruff.
  Build passes. GitHub on 3eacc0f2: Frontend, Backend and Mobile checks passed.
- **Merging later:** `merge-stays-editable` conflicts with this branch in the release notes only (same place for the bullet). `no-half-saves` (release notes) and
  `one-number-one-meaning` (`HistoryScreen.tsx`) conflict with #700, not with the search.

## Outside review, round 2 (item 4: 500 during an import)
- **Cause, confirmed:** the search read the exercise names, the matching workouts and the results' details each at its own moment. An import that
  committed after the names were read added a workout whose new exercise the search did not know: `KeyError` in `search_result`, answer 500.
- **Failed before:** the reviewer's `test_search_during_an_import_with_a_new_exercise` failed with that `KeyError`. My second test,
  `test_search_answers_from_one_moment` (another phone replaces the session before each query in turn), also failed on the old code and showed a
  quieter fault: 200 with nothing found, although there was a match before and after the save.
- **Changed:** `workout_search.py` does all its queries, and builds the answer, in one `one_moment` (#696). The limit of searches per minute stays outside.
  Nothing in it saves (`one_moment` refuses that). The import does not wait: in the test it commits (201) while the search reads.
  The search keeps no dictionary or cache between requests; only the fixed list of alternative names is shared. One sentence in `docs/TECHNICAL-REFERENCE.md`.
- **Results after:** 64 passed (search 17, `test_one_moment_reads`, `test_user_settings_reads`, `test_csv_import_safety`); ruff check and format clean;
  session search screen and history window, with the partly loaded week: 31 passed. No frontend change.
- **Speed, old and new code measured in turn twice:** the same. 1,652 workouts: `press` 30.2/29.7 ms before, 27.1/29.9 ms after; no match 25.7/25.6 before, 23.2/23.2 after.
- **Not done because of the stop:** the merge check against the other open branches, `test_exercise_aliases`, `test_history_windows`,
  `test_workout_app_import`, and GitHub's checks on 15730ba7 were not looked at.
- **Risks:** #703 now depends on #696. While a search reads (about 30 ms, up to 70), SQLite cannot reuse its `-wal` file, as with #696's other reads.
- **Commits:** 6259c743 (merge of #696), 7e43b291 (fix and the reviewer's test), 15730ba7 (second test).
  **Ready to merge:** after #696, once GitHub's checks on 15730ba7 and the merge check are clean.

## Outside review (findings, number 3: #703)
**Confirmed.** Offline, a session that is on the phone could not be opened when its week starts before the first saved day.

- **Root cause:** `FoundSession` in `SessionSearch.tsx` asked one question, "is the whole week loaded, with this session in it?", and treated "no" as "this
  session is not on the phone". With the first saved day in the middle of a week (always possible: saved history starts on the first of a month), every session
  of that week needed the server.
- **Now two questions** (`loadedDays` in the shared `frontend/src/historyWindow.ts`): is this session here, and is the whole week here?

| Case | What happens |
| --- | --- |
| Session here, week whole | as before, nothing is read |
| Session here, week partly here | it opens at once; the rest of the week is read; until then the week shows **no totals**, and one line says "Loading the rest of this week…" |
| The rest cannot be read, no connection | it stays open: "Only part of this week is saved on this device. The rest needs a connection." and **Try again**. It asks again by itself when the connection returns |
| The rest cannot be read, server fault | it stays open: "Could not load the rest of this week." and **Try again** |
| Session not here | "This session is not saved on this device. Opening it needs a connection.", as before; it now also opens by itself when the connection returns |

- **Files:** `SessionSearch.tsx`, `SessionSearch.test.tsx`, `historyWindow.ts`, `historyWindow.test.ts`, one passage in `docs/TECHNICAL-REFERENCE.md`. No server change, no release text, version untouched.
- **Tests added: 11.** Session search 6: opened offline in a partly saved week (from Monday and over two months, from Sunday, over two years), each then
  reconnected and taken back to the results; opened before the rest with a server fault, Try again and a delete; a week that starts with the first saved day; a session that is
  missing while another one of its week is saved. `historyWindow` 5.
- **Proof:** on the old code 4 of the 6 failed (the other two guard what already worked): no week was drawn, only the message that the session is not saved. All pass now.
- **In the running app, 390x844, sample-regular** (saved from Thu 1 Oct; the week is 28 Sep to 4 Oct): loaded, offline, searched "garage", opened at once with two saved
  sessions and no totals; reconnected, the week filled itself to four sessions with "4 workouts · 27 sets · 11.8 t", the session still open and focused; Back to the
  results with the word still there. Then online with a slow and failing server, and Try again. Then a session from 2024 that is not on the phone: the message offline, and it opened by itself once online.
- **Together with #700** (temporary local merge with ae55b35b, not pushed): the same drive passes, and the 2024 session found by search was repeated: Push workout, both exercises in their
  order, with the latest sets as #700 means it. I did not log the sets, and #700's own fix for finding 2 was not in it yet, so merged exercises were not tried.
- **Together with `feature/back-one-place`** (it changes how Back works): both changed neighbouring import lines in `HistoryScreen.tsx`, so I moved mine (b7e0fd54). The whole-app search tests failed there twice, only because my
  test had no real Home entry below the list. The test now has one (52628c23); in that merge all 6 pass, and the search screen, history entry and #700's repeat tests passed too (37).
- **Merge check:** clean with develop and 95 open branch refs, except the three old branches that already conflict with develop.
- **Local results:** SessionSearch 18, historyWindow 13, AppSessionSearch 6, useSessionSearch 4 pass (41); before the import change also workoutSearch 14. `tsc -b`, the build, eslint and prettier pass.
  Full suites were not run here. GitHub on 52628c23: Frontend checks and Mobile checks passed; Backend checks: in_progress when I handed back.
- **Decided differently from the finding:** nothing. Of the two honest choices for a partial week I took "no totals" plus one line that says why.
- **Remaining risks:** if a session reached the phone by itself from before the saved days (opened from an award or a record), the rest of its week can also arrive above it; a browser without
  scroll anchoring then moves the page. I did not try that case, nor a real phone. The three-branch mix of #684, #700 and #703 was not tried here.
- **Commits:** cd6547c9 (fix and tests), b7e0fd54 (imports only), 52628c23 (test setup only). **Ready to merge:** yes, once CI is green.
- **For the PR text**, after "Offline": "A session saved on the phone opens at once without a connection, also when only part of its week is saved; that week shows no totals until the rest has been
  read." And under tests: 42 new tests in four files, plus 5 in `historyWindow`.

## After the review
| Point | Now |
| --- | --- |
| 1. Forward, then Back, lost the search | Fixed (9017943e). The list's history entry gets its number when the search opens, and Forward no longer writes on the next screen's entry. Two new tests use Forward; both fail on the old code. In the browser: Forward and Back twice, the session stays open and the number stays on the list's entry |
| 2. Blank page after deleting the last page's only result | Fixed (59470b0d), offline too. The page before shows, the count leaves the session out while Undo runs, and Undo brings it back on its page. Two new tests. In the browser with 331 results: page 34 → page 33, "330 sessions", Undo → 331 |
| 3. Wrong statements | Corrected in the reference (f6069555), the two code comments and the PR text: name plus **one** note; about 30 ms, 60 to 70 ms with several thousand notes |
| 4. Typing pause | 400 ms (3d9e43d0) |
| 5. Index, paging across devices, reload | Not done, as decided. Not in the PR text |

Left as it is: after Undo has passed and until the server has deleted the session, the count includes it again (5 s for the 1,652-workout account on a
busy machine). The list itself does the same on `develop`, as the reviewer found.

## To decide or to know
1. **"In its place"** was read as: a result opens in its own week of the session list, inside the search screen, with the list's own cards (open, edit,
   export, delete, Undo). It does not jump to that page of the list behind it. Back returns to the results, with words and scroll position kept.
2. **Old exercise names cannot be found.** The app stores no name per logged exercise, so after a rename only the new name counts. Alternative
   names from the catalogue ("military press") are searched and shown as "Overhead Press (also …)".
3. **Not searched:** cardio logged outside a workout; workouts still waiting to sync (only the offline search sees them).
4. **An unnamed import** is found by its type ("Push"), the name the app shows, and not by the stored "Imported workout · date".
5. **A search takes about 30 ms on the server** for 1,652 workouts, and 60 to 70 ms with several thousand notes (the reviewer's figure).

## Final PR text

**Merge #696 first:** this branch contains it and uses its `one_moment`.

**Title:** Search past sessions by name, exercise or note

### What changed and why
A session from last spring could only be found by paging through the list. A search button now stands at the end of the first week's header in
**Training > Sessions**. The list starts exactly where it did (header 43 px high before and after, at every width from 320 to 440 px).

- **What is searched:** the workout's name and notes, exercise names and their alternative names, exercise notes and set notes. Every word must be
  there: in the workout's name and notes together, or in one exercise's name together with one of its notes. Case and accents do not matter ("ruckentag" finds "Rückentag"). `%`, `_` and
  `\` are ordinary characters. Two letters are enough; 100 is the longest.
- **Results:** ten to a page, newest first, in the short form of the session cards, with the matching words in bold and the piece of the note around them.
- **Opening one** shows its week with that session open. After a delete the results stay, and the page before replaces an emptied last page. Back returns to the results; Back from the editor or an exercise page opened there returns to the session, also after Forward.
- **Typing never waits.** The search asks after a pause of 400 ms, and the answer to older words is dropped.
- **Offline:** "Search needs a connection. Only sessions saved on this device since Thu 1 Oct 2026 were searched: 18 found." It searches again by
  itself when the connection returns. A session saved on the phone opens at once, also when only part of its week is saved; that week shows no totals until the rest has been read. A failed search says so and offers **Try again**.
- **Server:** one new read, `GET /api/workout-search?q=…&page=…`, for the signed-in account only, at most 120 searches a minute.
  All its queries see the database at one moment (`one_moment` from #696), so a search during an import answers as before or after it, and the import does not wait.
- The matching rule for the app is in `frontend/src/workoutSearch.ts`, a pure module the native app can use.

### How it was verified, and how to try it
Try it with a sample account: Training > Sessions, scroll to the list, press the magnifier, type `shoulder` or part of a note. Open a result, press an
exercise, then Back twice.

- Backend: 17 new tests (a save by another phone between any two of the search's queries, an import with a new exercise during a search, another account's names and notes never appear, `%` `_` `\`, accents, paging, limits, sign-in needed, unnamed imports).
- Frontend: 42 new tests in four files (rule, screen, history entry, whole app with editor, exercise page, Forward, delete and Undo, partly saved weeks), and 5 for the shared history window.
- Related existing tests, `tsc -b`, eslint, prettier, ruff and the production build pass. The full suites are left to CI.
- Driven in Chromium on isolated sample data: a late answer, a server failure, offline and back, keyboard focus, Forward and Back, and deleting the last page's only result.

### Risks
- The server reads the account's names and notes for each search. That took about 30 ms of processor time for 1,650 workouts,
  60 to 70 ms with several thousand notes, and 3 to 11 ms for 43 workouts. It grows with the history; the pause before asking and the limit per minute hold it down.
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
| After the fixes: workoutSearch 14, SessionSearch 12, useSessionSearch 4, AppSessionSearch 6, and the three other files that use the changed Back/Forward test helper | 244 passed, with a longer time limit (20 s) because of the load |
| Before the fixes, related: AppBackNavigation, AppMachinePhotos, AppPastWorkoutEditing, SharedWorkoutHistory, workoutHistory, startupShell, two release files | passed, but **SharedWorkoutHistory "puts reaction and comment buttons…" failed twice at a machine load of about 25** (in the group run and in one of two runs alone). At load 9 it passed 3 of 3 here and 3 of 3 on the untouched build. It waits 1 s for a lazily loaded sheet that this change does not touch, so I take it for the load |
| `tsc -b`, eslint, prettier, build | passed, again after the fixes |
| 24-step drive at 390x844 | all ok, before the review's fixes. After them only the two fixes were driven. Console: only the failure and the lost connection that the drive causes itself |
| Head of the list, 320 to 440 px, 100% text | header 43 px everywhere. In the three weeks seen that span two months ("26 Oct – 1 Nov"), the summary takes two lines at 320 and 330, inside the same height |
| 200% text | everything readable. The first header is no taller than before for regular (139 / 111 / 86 px at 320 / 360 / 440, before 143 / 120 / 120); heavy, with longer numbers, has 139 at 360, not compared with the untouched build. **In the results the pager is wider than the screen at 320 to 350 px**, so the screen scrolls sideways by up to 19 px; it is the app's own pager, which does the same in the list. Left alone |
| Accounts | regular, heavy (1,324 results, last page, oldest session), edge (long names, lb), new (no sessions, so no button). edge has one missing picture (404), as on the untouched build |
| 320x568, 1440x900, light and dark, a page of weeks without sessions | looked at, fine |
| `wrap-check` for `sessions`, six widths, against a fresh run of the untouched build | **New 0, Fixed 0.** "At more widths": 4 lines, all one thing: in edge, "110 / sets" of a 26,412,586 lb week now also breaks at 344 and 360 (before: 320). The tool checks the list and its cards; the search screen itself was swept with my own script and the same rules |
| Merge check, after the fixes | clean with develop and the open feature branches, local and on GitHub (68 refs), B1 and C9 among them. Left out: `feature/app-review-working-notes` (app files deleted) and three old branches that already conflict with develop (`lock-body-sex-inline-measurements`, `trash-icon-only-delete`, `workout-save-notes-button`). The Forward test helper is word for word the one in `feature/keep-unsaved-split`, as two versions would have conflicted |

The new shared module only imports other shared modules. I did not run the mobile checks; CI does.

## Pictures: `/tmp/relay-review/media/search-sessions/`
Sizes 390x844 (light and dark), 360x780 and 440x956 (dark); same day and data. The reviewer asked for none to be retaken. For the PR, in this order:
1. `before-list-390x844-light.png` and `after-1-list-390x844-light.png`
2. `after-3-results-390x844-light.png`, `after-4-session-390x844-light.png`
3. `after-6-offline-390x844-dark.png`

Also there: `after-2-open-…`, `after-5-nothing-…`.

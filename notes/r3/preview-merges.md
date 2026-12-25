# Merging all open pull requests: order, and the local preview branch

**The current state is at the top of /tmp/relay-review/PREVIEW.md (03:25 UTC); below, 03:10 UTC** (machine restarted at 02:41; every heavy step now goes through `heavy.sh`, by `r3/when-free.sh`).
- `tmp/preview` (local, never pushed): develop, `preview/` and the heads of all open pull requests up to #734 except #678. No conflict as merge commits. `tsc -b` on the head with
  #714, #715, #718, #719, #731, #732 (2f6d4685), #733 and #734: clean (02:58), so #681 x #732 is settled.
- The stand-in follows #733 (counts without cardio-only workouts, `zones_set`, `kind` in the calendar) and #718 (a cardio session goes along when its exercise moves: `standin/entries.ts`).
- **One command from merged branches to a tested dist:** `/tmp/relay-review/r3/mix/all.sh <numbers>` (merge, types, the tests they change or lean on, `preview/refresh.sh`, browser checks).
  `--from tests|refresh|browser` goes on from there. Results: `r3/mix/refresh.log`, `r3/mix/browser-*.log`, pictures in `/tmp/relay-review/preview/shots`.
- **The stand-in agrees with the real server on every answer** for new, regular, heavy and edge, as recorded and after every kind of change (search, award question, weekly streaks, live-workout
  saves and finishing, cardio with metrics, the sign-up check, merged exercises).
- **Two pairs that turn a test red (tests only, both edits tried on the mix, 60 of 60 pass):**
  - #720 x #727, `CardioScreen.test.tsx` "confirms an edited session in a toast": #720 replaces `Element.prototype.scrollIntoView`, #727 `HTMLElement.prototype.scrollIntoView`, which hides it.
    Edit on #727: `Element` instead of `HTMLElement` in both places (`r3/merge-edits/727-test.patch`).
  - #698 x #722, `apiConditionalReads.test.ts` "says that your own could not be read": #698 says "Cannot reach the server…" where #722 expects "Failed to fetch".
    Edit on #722: `.rejects.toThrow()` (`r3/merge-edits/722-test.patch`).
- Other failures in 132 web test files (22 groups) were waits that are too short at load 45: they pass with longer ones (`r3/mix/relaxed.config.ts`), or, for `AppExerciseSwap` "asks every time", with more than its own 30 s.
- Seen in passing, also on develop: the progress of a lift trained twice on one day lists the two sessions by their random ids (`exercise_progress` in tracker.py), so "latest" can be the earlier one.

Started 24 Dec, 20:15 UTC. Script: `/tmp/relay-review/merge-order.py` (its head says how to run it). Last output: `r3/merge-order.out`.

## Done so far
- develop's history has merge commits only ("Merge pull request #…"), so the owner merges that way.
- Order that works, as merge commits, no conflict in any file: the numbers from low to high (#676, #677, #679 … #719), then #678.
  No two of the 44 open pull requests conflict with each other.
- `tmp/preview` holds the current head of all of them except #678 (29bc4cb5, then one clean-up commit). Its files are the same, byte for byte,
  as those of the trial merge from develop (tree 1dfe3a29), apart from `preview/` and the documents of #678.

## Resolutions in tmp/preview
Every conflict came from an older state of the same pull requests in this branch (#693, #707, #708, #710 had been changed since). Each was settled
with the file of the trial merge, so the person merging on GitHub meets none of them.
| Merge | Files |
| --- | --- |
| #688 | RELEASE-NOTES.md, release.json, unansweredDraftSaves.ts (old `copyRead` note of #693 / numbered saves), PARITY.md |
| #691, #697 | TECHNICAL-REFERENCE.md |
| #693 | RELEASE-NOTES.md, release.json, PARITY.md |
| #707, #708 | RELEASE-NOTES.md, release.json, TECHNICAL-REFERENCE.md |
| #710 | RELEASE-NOTES.md, release.json |
| after #719 | TECHNICAL-REFERENCE.md: one paragraph ("One commit saves everything a restore changes") was there twice; one taken out |

## Findings
1. #700: in release.json the bullet "Repeat a workout" is the first one, in RELEASE-NOTES.md the third. #703 has the same.
2. **#690 and #716 don't fit together (tests only).** Whichever is merged second turns red. #690's helper `tomorrow()` in
   `backend/tests/test_unchanged_answers.py` changes `read_cache.date`; since #716 the day comes from `member_today()`. Two tests fail:
   `test_a_label_kept_from_yesterday_costs_nothing_from_the_second_opening`, `test_an_answer_too_long_to_keep_is_still_recognised`.
   Edit, on #690's branch: `r3/merge-edits/690.patch` (works with and without #716; all 8 tests about days pass on the merged code).
3. As squashes 13 of the 44 would conflict (every pull request that holds another one's commits), so: always "Create a merge commit".
4. Checks on the merged code (tmp/preview): web typecheck, stand-in typecheck, `ruff`, eslint and prettier on the touched files, `.github/scripts` tests: clean.
5. **#700 and #718 don't fit together (one test).** `test_exercise_merge.py::test_older_history_reads_every_merged_row_of_one_workout_only` (#700) merges
   `one`, then `two` into `three` and expects the sets in the order of the workout. With #718 each merge joins the sets in the workout itself, so they come as
   20, 100, 80, 75, 90 instead of 20, 100, 90, 80, 75. Same numbers, no set lost. Whichever is merged second turns red.
   Edit, on #700's branch, one line: `for source in (one, two):` → `for source in (two, one):` (`r3/merge-edits/700.patch`). Passes on #700 alone and on the merged code.
6. Six orders drawn at random (each pull request only after the ones it needs): no conflict, and all six give the same files, byte for byte (`merge-order.py --shuffle 6`).
   So the owner may merge in any order that respects "Merge #x first"; low to high is the simplest.
7. The stand-in of the preview does not know `GET /api/workout-search` (#703) or the question of `check_awards` (#713, `awards_at_stake`). To do before the next preview build.
8. `src/AppWorkoutRecovery.test.tsx` fails by the dozen at load 50 with the normal 5 s limit (one slow test drags the rest along); with `--testTimeout=90000` all 187 pass.

## Branches still to come (as pushed at 21:15 UTC) against the 44 open pull requests
Clean with all of them and with each other: first-start-filled, records-assisted-bodyweight, split-editor-in-one-piece, pages-in-one-piece, missed-day-plan, back-one-place, finishing-touches (early state).
| Branch | Meets | In |
| --- | --- | --- |
| unchanged-never-again | #677 | PARITY.md |
| one-number-one-meaning | #694 | ExerciseLibraryList.tsx and its test |
| one-number-one-meaning | #699 | CardioGoalCard.tsx, CardioScreen.tsx and its test, HistoryScreen.tsx |
| question-says-what-differs | #699, #700, #703 | App.tsx |
| cardio-without-signal | #681 | TECHNICAL-REFERENCE.md |
| cardio-without-signal | #699 | App.tsx |
| body-history-colors | #698, #699 | lightMode.css, TodayScreen.tsx |
| popups-wait-for-home | #686 (and #705, #709, #713 which hold it), #693, #699, #701 | UnlockSpotlight.tsx; TECHNICAL-REFERENCE.md; App.tsx; release notes |
| next-reward | #681, #693, #714 | ProfileBorderPicker.tsx, ProfileIdentity.tsx, ProfileScreen.tsx, SharedProfiles.tsx; TECHNICAL-REFERENCE.md; release notes |
Fix before the pull request opens: merge the named branch in (and say "Merge #x first"). Run again: `python3 /tmp/relay-review/merge-order.py --only none --pairs feature/<name> …`

## Style rules
No two pull requests set the same property of the same selector differently (r3/meet/css.py; #692 and #701 add the same three lines for WholeParts).
Functions changed by two or more pull requests that don't know each other: r3/meet/meet.json (55; list used to choose the tests).

## Tests on the merged code (logs in r3/preview-tests/; run again with server.sh, web2.sh, mobile.sh there)
- 21:16 UTC: server groups 1 and 2 (16 files that two or more pull requests change): 473 pass, 1 fails (finding 5).
- 21:25 UTC: web groups 1, 2, 22: all pass; `AppExerciseSwap > asks every time, from every type to every other` hit its own 30 s limit at load 62, to run again alone.
6b. **#701 and #713 don't fit together (one test).** `AppWorkoutConflict.test.tsx > … > asks once with what would go, then saves on Save anyway` (#713, also in #716)
   looks for "Bench Club II"; since #701 the dialog keeps the numeral with the name by a no-break space. On screen all is right. Whichever is merged second turns red.
   Edit, on #713's branch, line 384: `awardsDialog()?.textContent` → `awardsDialog()?.textContent?.replace(/\u00a0/g, ' ')` (`r3/merge-edits/713.patch`). Being tested.
- 21:31 UTC: the edits for #690 and #700 were pushed by the coordinator and merged into tmp/preview.

## What GitHub does (read from its settings)
- All three ways of merging are allowed, so the owner must pick **Create a merge commit** (squash makes 13 of 44 conflict).
- The three checks are required, but a branch need not be up to date. So a green pull request can be merged although it doesn't fit what was merged before it;
  a misfit shows up as a red run on `develop` after the merge, not on the pull request. That's why findings 2, 5 and 6b matter: fix them before merging.
- Head branches are deleted on merging; every pull request has `develop` as base, so no other one is affected.
- 75 bullets in the 1.5.0 announcement once all are in (36 now): may want trimming when the release is prepared.

## 22:00 UTC: with #720, #721, #722 (47 open)
- **#677 x #722: conflict in mobile/PARITY.md**, whatever the order: both add a line at the top of "Known gaps". (After "Plate calculator" it would meet #681.)
  Edit, on #722's branch: move its line "**Unchanged workouts and profile:**" to after "**Finished workout:**" (`r3/merge-edits/722.patch`). With it: no conflict in any order.
  Places for PARITY lines that meet nobody: `python3 /tmp/relay-review/parity-anchor.py <branch> "- **Start of the line" [other branches]`.
- #720 holds #695 too; its description names only some of what goes first (the script reads the commits, so the order is right).
- Phone app on the merged code: type check clean, the 4 test files the pull requests changed: 35 pass. Server group 3: 141 pass.
- **#721 x #723: conflict in release.json and RELEASE-NOTES.md** (22:05 UTC). Edit, on #723's branch: move the bullet "**Split editor and Settings:**" to directly after
  "**Splits:**" in both files (`r3/merge-edits/723.patch`). Free places for bullets, without touching a worktree: `python3 /tmp/relay-review/bullet-anchor.py <branch> "**Name:**"`.
- `r3/merge-edits/713.patch` tested on the merged code: passes.
- Web, second batch (32 test files of one pull request that lean on another's code): all pass.
- 22:20 UTC: tmp/preview also holds #714's new head, #720, #721, #722, #723. Two conflicts, both "keep both lines": PARITY.md (#677/#722) and the release notes (#721/#723).
  The person merging on GitHub meets both until the two edits above are pushed.

## 25 Dec 07:10: see the top of PREVIEW.md (head 343cb1e6)

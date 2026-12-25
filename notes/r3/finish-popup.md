# C4 finish-popup (25 Dec, 07:00 UTC): review fixes done

Branch `feature/finish-says-what-you-did` at 2f715a19, pushed, worktree /home/user/wt/finish-popup. Merged in: #720, #724, #733, #736 (1c0e603b), and theirs. PR text: pr/finish-popup.md, no placeholder left.

## Fixes after the review (4f9154ff code, docs and tests; 2f715a19 whole-app tests)
1. Resumed and finished again: `completeWorkoutSave` gives the server's answer to the open pop-up first, and leaves out every record a pop-up of this workout has named.
2. Closed offline, reopened, online: the waiting entry has an optional `pendingSave.namedRecords`. Only `payload` is sent, so the field never reaches the server. Entries without it are read. 1.4.2's own queue code, taken from its tag, reads an entry with it.
3. "Heaviest yet" counts every set with at least one rep: missed, drop set and warm-up too. For condensed older training it needs a new response field, `heaviest_weight_kg`; without it (older server) the claim is left out.
4. TECHNICAL-REFERENCE and test_finish_lines.py: old server checks gone, "before 1.5.0".
5. Tests for the unguarded rules added; with each rule switched off its test fails (normalised asked; converted machines; block or fresh start before the known days; workout dated before them).
6. PR text: the four sentences are corrected (now four API additions), a risk line for the device field and a "said once" check added.

Also covered: a pop-up that only said "best since 2 Oct" names no record, so the server's record is announced after all.

| Check | Result |
| --- | --- |
| New tests on the old code | red: 3 whole-app, 4 heaviest, 2 queue, 1 backend; each for the right reason |
| Whole-app file on the new code | 19 pass |
| Same file with one part of fix 1 or 2 taken out (3 ways) | fails each time |
| pytest, 8 files; ruff | pass |
| Walk 1, resume and finish again, 390 px | no message after the second finish; answer stored in the open pop-up (`media/finish-popup/fix-resume-390.png`). Finishing within seconds of the tick, the live workout's own "All time PR" message can still be up; that is old behaviour. |
| Walk 2, offline, close, reopen, online | no message; server has both records |
| Walk 3, 80 kg × 2 missed, then 77.5 kg × 1 | no "heaviest" line |
| `git merge-tree` with every branch in prs.txt | clean, except #693: two neighbouring paragraphs in TECHNICAL-REFERENCE.md. Keep #693's on the queue and mine on the pop-up. |
| Last run at 2f715a19 | `tsc -b`, ESLint, Prettier exit 0; 11 more web test files, 379 pass |
| Mobile typecheck (`tsconfig.check.json`) | exit 0; jest was not repeated for these fixes |

Not done, on purpose: the dot at the end of the wrapped note (not one line); cardio's second run of the day (the claim is true as it stands).

## Before the review: new since the pause
- d620f34c merges #736. The reward is one of the pop-up's lines (`news.reward`), worked out in `describeFinish` with the whole summary. `shownReward` in finishLines.ts shows it only without a lift and a tip. The waiting workouts are checked before `finishedQueue.queue()`.
- #736's own check inside `finishReward` (no machine change, no plateau) is replaced by that rule. Its test for it moved to finishLines.test.ts and FinishedWorkoutPopup.test.tsx.
- 4d379295: two tests in the whole app: the reward shows; it stays away while another finished workout waits. With the rule switched off the second one fails.
- Found on the pictures and fixed: at 350 px the volume broke as "8,380 / kg" (f177e2e5); at 200 % text the reward ran out of its card (621b064b).

## Proven before the review
| What | Result | Commit |
| --- | --- | --- |
| `tsc -b` (exit code read), Prettier, build | pass | tsc 4d379295, build 621b064b |
| ESLint, 218 files against #736 | no error; 2 warnings in `useWorkoutConflictPrompt.tsx`, not mine | d620f34c |
| 13 web test files near the change | 393 pass | d620f34c |
| Popup, whole-app finish, finish lines, reward, once more | 119 pass | 621b064b |
| pytest, 8 files; mobile typecheck; jest `features/workout` | pass; pass; 253 pass | 4d379295 |
| Server delayed 2.5 s, 360, 390, 440 px | one height, 383 px | f177e2e5 |
| 200 % text at 320 px, dark at 320 px | one height each | f177e2e5 |
| Offline, then online, 390 px | one height, four server records match | 4d379295 |
| First workout greeting, 320 px, offline | seen | 4d379295 |
| Widths 320 to 440 px in steps of 10, two workouts | no figure, name or button breaks, nothing over the edge | f177e2e5 |
| Reward row at 320 and 390 px; at 200 % text | seen; one height, inside its card, at 320 and 390 px | 4d379295; 621b064b |
| Long names at 320 px | one height; 320 to 440 px without overflow, in pounds; a 45-letter word breaks inside, on purpose | 621b064b |

## With #739 (feature/home-moves-on-offline)
- `git merge-tree` with every open branch in prs.txt, #739 included: no conflict.
- Both merged in a throwaway copy: typecheck, build and 290 tests pass. Offline at 390 px the pop-up reads well with both lines.
- Its line goes when the connection returns, so the sheet gets 39 px lower then (54 px at 320 px). If the connection is lost less than 20 s before finishing, the line comes later, while the pop-up is open. This is #739's behaviour; whoever goes last could keep the line's room.

## Left open
- The note "Plus 2 warm-ups and 1 cardio · compared with Thu 24 Dec" takes two lines below 410 px and the first ends with the dot. Small; I left it.
- The full CI has not run on this branch; it starts with the pull request.

## What a reviewer should attack
- `checkedLifts` and `data-opened`: can a corrected line be longer than the first one (320 px, 200 % text)?
- `closedFinishes` in App.tsx: a record said twice, or never.
- `machine_factors` after merging exercises, and an app from before this change.
- Only `mobile/PARITY.md` changed under `mobile/` by me. Existing tests with new expectations: test_personal_records (new field), AppWorkoutRecovery (the record is named in its line), TrainTogetherLive ("1 set"), finishSummary (see above).

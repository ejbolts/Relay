# C4 finish-popup (25 Dec, 05:00 UTC): ready for review

Branch `feature/finish-says-what-you-did` at 621b064b, pushed, worktree /home/user/wt/finish-popup. Merged in: #720, #724, #733, #736 (1c0e603b), and theirs. PR text: pr/finish-popup.md, no placeholder left.

## New since the pause
- d620f34c merges #736. The reward is one of the pop-up's lines (`news.reward`), worked out in `describeFinish` with the whole summary. `shownReward` in finishLines.ts shows it only without a lift and a tip. The waiting workouts are checked before `finishedQueue.queue()`.
- #736's own check inside `finishReward` (no machine change, no plateau) is replaced by that rule. Its test for it moved to finishLines.test.ts and FinishedWorkoutPopup.test.tsx.
- 4d379295: two tests in the whole app: the reward shows; it stays away while another finished workout waits. With the rule switched off the second one fails.
- Found on the pictures and fixed: at 350 px the volume broke as "8,380 / kg" (f177e2e5); at 200 % text the reward ran out of its card (621b064b).

## Proven on the merged code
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

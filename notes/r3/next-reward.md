# C5 next-reward: READY FOR REVIEW

Branch `feature/next-reward` at 80be4f5c, pushed, nothing uncommitted. PR text: `/tmp/relay-review/pr/next-reward.md`.
Contains #705 (with #682, #686), #681 and #706. My servers are stopped, my trial worktrees removed.

## Merging
- `merge-order.py --only none --pairs feature/next-reward`: no conflict with any open pull request.
- **#681** is merged in: real overlap in four profile files. **#706** is merged in: `size` on `ProfileAvatar` comes from there, not #720.
- **#714, #720, #728 and #693** only touched the same lines of notes. Mine moved, so they need not come first.
- **#699** removes `homeReadsShown`, which I used: git was silent, but the merged app crashed. I now use `loading`, which both keep.
- **Not mine, needs a fix: #681 and #732 together fail the typecheck.** `useToastOnClose.test.tsx` (#732) passes `more={0}` to
  `UnlockSpotlight`; #681 removed that prop. Whichever goes second drops the line. It is the only type error with everything merged.
- **C4 (`finish-says-what-you-did`, no pull request yet) conflicts** in `App.tsx`, `FinishedWorkoutPopup.tsx` and its test,
  `WorkoutLoggerScreen.tsx`, `finishSummary.ts`. Both let the logger hand the save a function. To join them: compute the reward
  inside C4's `describeFinish`, skip it while another finished workout waits to be sent, and draw `.next-reward` only when no lift
  is a record and there is no tip. I read C4 at 2ac7842c, while it was still being built.
- A11 (`popups-wait-for-home`) merges cleanly.

## Changed since the pause
- D22: the rule left `finishSummary.ts` and arrives with the logger. Before Home: +113 bytes of script (brotli).
- The limit went from 91 to 183 days (a newcomer without logged times saw only "1 collected" after First Steps).
- The row can shrink: at 200 % text it had widened the whole card.

## Checks
| Check | Result | On |
| --- | --- | --- |
| 16 related test files, 211 tests | pass | the commit before the last |
| `nextReward`, `ProfileNextReward`, `finishSummary` tests (36) | pass | 80be4f5c |
| Typecheck web | clean | the commit before the last; the last one inside the trial merge below |
| Typecheck native, ESLint, Prettier | clean | 80be4f5c |
| Trial merge with all 57 open pull requests: 6 test files, 74 tests | pass | 80be4f5c |
| Trial merge: typecheck | 1 error, #681 with #732 (above) | 80be4f5c |
| wrap-check `profile,collection`, 3 accounts, 6 widths | 7 new against the old baseline, all from #705's texts; 15 fixed | 80be4f5c |
| Finish pop-up without and with a record | row shown / absent from the start | 80be4f5c |
| Home, sample-heavy, 6 rounds each | median 457 ms after, 404 before, range 324 to 583 | 80be4f5c |

With slow tests at the normal 5 s limit `AppFinishSummary.test.tsx` timed out on this busy machine; it passes with 60 s.

## Known gaps
- Offline and "right after earning" were run before the last commit. The reward named after First Steps is covered by a test only.
- "Next: Bench Club IV" in the Collection takes two lines on the narrowest phones.
- The finish pop-up was photographed, not run through `wrap-check`; its row was measured at 13 widths instead.
- REWARDS.md lists "weeks" among the rewards for turning up; the ones that only add up are months.
- Heavy sees only "47 collected": it has every reward of this kind.

## What a reviewer should attack
- `nextReward.ts`: a reward named that needs more training than usual, above all seasons (`SEASON_ROOM`, five days a week).
- `finishReward`: a wrong count (backdated, resumed or second workout of the day, one still waiting to be sent).
- `key="identity"` in `SharedProfiles.tsx`: anything that relied on the profile card starting afresh.

## Best pictures (`/tmp/relay-review/media/next-reward/`)
`profile-regular-{before,after}-390x844`, `collection-new-{before,after}-390x844`, `finish-regular-{before,after}-390x844`,
`finish-regular-after-record-390x844`, `collection-strength-level-after-390x844`, `collection-standard-after-390x844`.

# Run log

Where this review stands, so a new session can continue from here. Base: `develop` at `6b2d36a1`
(pending 1.5.0; the live app was 1.4.2). Newest entry first.

- **26 Dec, 04:45 UTC:** the last findings of the outside review are fixed: #681, the words of #680 and #686, and cardio on
  Home (#761, after #733). The commits for checking again are in round 6 of [`OUTSIDE-REVIEW.md`](OUTSIDE-REVIEW.md). Also
  new: #759, three native tests that failed by chance, and #760, one server test that fails with the FastAPI of 25 December.
  **86 pull requests are open. Order: #760 first, then by number, #678 last.** Merged for real in that order, there is no
  conflict. On that version all 6,010 web and 1,321 native tests pass; the full server run is being repeated on it. Types,
  lint and format are clean. Late rewards, the new words and a cardio-only account were tried in the app with everything merged.
  Before #761 was in, the full run also showed two test-only commits of #751 and #752 missing from the earlier trial copy;
  the pull requests themselves were right. Nothing is merged or deployed.
- **26 Dec, 02:15 UTC:** the outside review of 16 more pull requests left two faults, both fixed by the second machine: E10
  (#757) and E11 (#758). 83 pull requests are open, all green. By number, with #678 last, there is still no conflict, and
  370 related server tests and 175 related web tests pass on everything together. Release #720 only together with #758.
- **25 Dec, 16:30 UTC: finished.** 81 pull requests are open, #676 to #756, all green and without conflicts. The owner merges
  them by number, with #678 last, as merge commits. The preview holds all of them. Every server of the review is stopped.
- **25 Dec, 15:35 UTC:** the last two changes are open, E9 (#755) and E8 (#756): 81 pull requests, #676 to #756, all green.
  Merged by number, with #678 last, there is still no conflict. All 626 pictures and 114 links of the picture pages were
  checked. The speed of everything together is in [`FINDINGS.md`](FINDINGS.md) ("Result"): saving weigh-ins and cardio, and a
  phone left alone with Relay open, are more than ten times quicker or calmer; a live workout is about twice as quick;
  opening the app and changing tabs are as before.
- **25 Dec, 12:10 UTC:** every planned change has its pull request: 79 are open, #676 to #754. New: E7 (#753) and E2
  (#754). GitHub's checks pass on all of them. Merged by number, with #678 last, there is no conflict in any file, as long
  as each is merged with a merge commit and not squashed. The preview, with everything up to #752, was compared with the
  real server for its four accounts and used in a browser on every screen, without an error of the app. It is a private page
  of the owner. Left: the preview with #753 and #754, the final speed measurements, a memory report from the second machine,
  and the summary. The 5-hour usage limit renews at 12:50 UTC.
- **25 Dec, 11:00 UTC:** 77 pull requests are open, #676 to #752. New: D23 (#744), E1 (#746), E3 (#743), D24 (#745),
  E5 (#747), E4 (#748), D25 (#749), A15 (#750), E6 (#751) and A5 (#752). The fourth round of the outside review is finished:
  its eight cases and three found along the way are fixed and checked, see [`OUTSIDE-REVIEW.md`](OUTSIDE-REVIEW.md). A5 has
  to be in the same release as the others: without it, all of them together leave the list of splits open after a split is
  saved. Being built by the second machine: E2 and E7, the last two. Then the preview, the final speed measurements and the
  summary. The 5-hour usage limit renews at 12:50 UTC.
- **25 Dec, 08:10 UTC:** 67 pull requests are open, #676 to #742. New: C4 (#741) and the second part of D22 (#742): everything
  together now loads 270 KB before Home, against 272 KB today. B10 was dropped after measuring. A person's walk through all
  changes together found no lost training and a few faults, which are D23, D24 and D25 in `CHANGES.md`. A second machine
  joined at 07:16 UTC: it reviews, and builds section E. Reviewed, with corrections being made: A5, A15. In review: D23,
  D24, E3. Being built: D25, E1, E2, E5. E4 and a fourth outside review go to another assistant, whose findings come in on
  the branch `feature/outside-review-round-4`. Proposed: a shorter "What's new", [`WHATS-NEW-DRAFT.md`](WHATS-NEW-DRAFT.md).
  Then the preview, the final speed measurements and the summary.
- **25 Dec, 04:25 UTC:** 64 pull requests are open, #677 to #740. New: D10 (#739) and the first part of D22 (#740). With all
  of them and #676 merged together there is no conflict, and the types, the build and the tests around the newest twelve pass.
  One test in #702 leaned on a pop-up that #734 moves; fixed in #702. Before Home, everything together loads 288 KB (305 KB
  without #740, 273 KB today), so the second part of D22 is still needed. After the limit renews at 05:20 UTC: C4, A5, A15
  and B10 (built or half built), D22's second part, the preview, the final speed measurements and the summary.
- **25 Dec, 03:45 UTC:** 62 pull requests are open, #677 to #738, counting these documents. New since the last entry: D13
  (#728), D12 (#729), D19 (#730), D21 (#731), D11 (#732), C8 (#733), A11 (#734), D20 (#735), C5 (#736), A14 (#737) and B2
  (#738). The third round of the outside review is finished: its five faults are fixed in #714, #715, #718, #719 and #731,
  see [`OUTSIDE-REVIEW.md`](OUTSIDE-REVIEW.md). In review: D10, D22. Built, still to join with another change and to be
  reviewed: A5 (with #735), C4 (with #736). Half built: A15, B10. Then the preview, the final speed measurements and the
  summary. The 5-hour usage limit renews at 05:20 UTC.
- **24 Dec, 23:05 UTC:** 51 pull requests are open, #677 to #727. New: D15 (#725), A13 (#726) and A10 (#727). The rehearsal
  with all of them found no conflict, but one crash that git does not see: #676 uses a name #720 no longer brought along.
  Fixed in #720. D16 was built, reviewed and dropped (see `BACKLOG.md`). One agent works until the limit renews at 00:20 UTC.
- **24 Dec, 22:30 UTC:** 48 pull requests are open, #677 to #724, counting these documents. New: D9 (#720), A17 (#721),
  D14 (#722), A18 (#723) and A12 (#724). Most work rests until the 5-hour usage limit renews on 25 Dec at 00:20 UTC;
  everything is committed and pushed. Three short checks go on: A10, A13 and D15. Built, waiting for a review: D16. Review
  half done: D13. Corrections half checked: C8, D19. Half built: A5, A15, B2, D11, D21. Paused: A11, C5. Not started: A14,
  B10, C4, D10, D12, D20. Two pairs of the new pull requests met in one line each; both are settled.
- **24 Dec, 21:30 UTC:** work went on at 19:23 UTC. D17 is open (#719), which makes 43. A rehearsal merged all open pull
  requests, #676 included, into `develop` one after another: by number, from low to high and #678 last, there is no
  conflict in any file, as long as each is merged with a merge commit and not squashed. Six other orders that respect
  "Merge #x first" gave the same files. Reviewed, with corrections being made: A10, A18, C8, D9, D14, D19. In review: A17.
  Being built: A5, A12, A13, A15, D11, D13, D15, D21. Not started: A14, B2, B10, C4, D10, D12, D16, D20.
- **24 Dec, 17:45 UTC:** four more pull requests came out of the last quiet minutes: D3 (#715), D1 (#716), C13 (#717) and
  D4 (#718). That makes 42, counting these documents. No work is running until the usage limit renews at 19:20 UTC.
  D17 comes first then.
- **24 Dec, 17:25 UTC:** 38 pull requests are open, #677 to #714, counting these documents. The outside review is finished:
  all eight faults are fixed and joined in one test, see [`OUTSIDE-REVIEW.md`](OUTSIDE-REVIEW.md). Stopped safely near the
  5-hour usage limit, which renews at 19:20 UTC; everything is committed and pushed. Ready for a pull request after a
  short last look: D1, D3, D4. Waiting for a second look: C13, D9. Waiting for a first review: A10, D19. Corrections
  or checks half done: A17, A18, C8, D14, D17. Half built: A5, A11, A12, A13, C5. Not started: A14, A15, B2, B10, C4,
  D10 to D13, D15, D16, D20.
- **24 Dec, 16:25 UTC:** 36 pull requests are open, #677 to #712. All five cases of the outside review's second round are
  fixed and checked by reviewers who did not build them, and #684, #695, #696, #700 and #703 passed a joint test in a
  browser. The last step is adding that joint test to #703. In review: D9, D17, D18. Being corrected after a review: A18,
  C10, C13, D3, D4. Being built: A10, A17, C8, D1, D19. Paused: A5, A11, A12, C5. Not started: A13 to A15, B2, B10, C4,
  D10 to D16. D4 no longer rewrites old workouts when the server starts: its review showed that this could take an earned
  border away.
- **24 Dec, 12:30 UTC:** 31 pull requests are open, #677 to #707. Stopped safely at the 5-hour usage limit, which renews
  at 14:20 UTC; everything is committed and pushed. An outside review of nine pull requests found eight faults. Fixed: one
  in #684, two in #700 and two in #703 (#700 and #703 now need #696 first). Under way when work stopped: sets lost after
  a lost answer in #688, leftovers after account deletion in #693, sign-up that can't be repeated in #691. Built, waiting
  for a review: C7, C10, D3, D5, D8. Half built: A5, A10 to A12, A17, A18 (review half done), C5, C13, D1, D4, D6, D7,
  D9. Not started: A13 to A15, B2, B10, C4, C8, D10 to D16.
- **24 Dec, 10:20 UTC:** 26 pull requests are open, #677 to #702, and all of them merge together, also with #676. Being
  built: A10, A11, A12, A17, A18, B9, C7, C10, C13. In review: C6, C12. Not started: A5, A13, A14, A15, B2, B10, C4,
  C5, C8. The machine stopped at 09:33 and nothing was lost. At the owner's request, a second sweep now looks for more:
  speed, reliability, and the combined build as members use it.
- **24 Dec, 08:20 UTC:** 24 pull requests are open, #677 to #700, counting these documents (#678). Each change's state is
  under **Status** in [`CHANGES.md`](CHANGES.md). In review: C6. Built, waiting for a review: A9, C12. Being built: A16,
  A18. Not started: A5, A10 to A15, A17, B2, B9, B10, C4, C5, C7, C8, C10, C13. The "− 2.5" and "+ 2.5" buttons in a
  set were removed again at the owner's request.
- **24 Dec, 01:40 UTC:** six pull requests from this review are open: #677 sign-up, #678 these documents, #679 weekly
  review, #680 weekly streak, #681 reward popup, #682 faster awards. In review: A1, B7. Being finished: A2, A4, A8, B1,
  B3, B4, C2. Being built: A3.
- **24 Dec, just after midnight UTC:** resumed on the same machine. First the speed checks that were too noisy before (A1,
  A2, B3, B4) and the fixes that reviewers asked for (B7, B8, C1, C3); then the half-built changes; then new ones.
- **23 Dec, night: paused at a usage limit, nothing is running.** Everything is committed and pushed.

  | State                                         | Changes                                                                                                                                                                    |
  | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | Pull request open, checks green               | S1 [#677](https://github.com/ejbolts/Relay/pull/677), C11 [#679](https://github.com/ejbolts/Relay/pull/679), this folder [#678](https://github.com/ejbolts/Relay/pull/678) |
  | Reviewed, fixes under way                     | C1, C3                                                                                                                                                                     |
  | Review half done                              | B7, B8                                                                                                                                                                     |
  | Built, waiting for a measurement and a review | A1, A2                                                                                                                                                                     |
  | Half built                                    | A4, A8, A9, A18, B1, B3, B4, C2                                                                                                                                            |
  | Not started                                   | A3, A5, A6, A7, A10 to A17, B2, B5, B6, B9, B10, C4 to C10, C12, C13                                                                                                       |

  **To continue:** the working files are on `feature/app-review-working-notes` (no pull request, never merge it). Copy its
  `notes/`, `scripts/` and `patches/` to `/tmp/relay-review/`. Each paused change has a `notes/r3/handover-<change>.md`
  that says what is done, what is left and what not to trust. `BUILDER.md`, `REVIEWER.md` and `ANCHORS.md` brief new builders
  and reviewers. Finish C1, C3, B8, B7, A1 and A2 first, then the half-built ones, then start new ones.

  **Measure while the machine is quiet.** With a dozen builders at once the timings were too noisy to trust.

  **The interactive preview** works for all four accounts and the sign-up. Its source is `preview/` on the same branch. It
  still needs the pull requests combined under it, new recorded data, and publishing.

- **23 Dec, night:** Round 2 is finished for all three categories: 18 experience, 10 performance and 13 feature changes in
  [`CHANGES.md`](CHANGES.md). The wrapping sweep is in [`FINDINGS.md`](FINDINGS.md).
- **23 Dec, evening:** Round 3 has started for features nobody else is touching: weekly streak (C1), unlock popup (C3)
  and weekly review (C11). Round 2 for experience and performance: both proposals are written, two challengers each are
  testing them. The preview's stand-in server is being built on a local branch, `tmp/preview`.
- **23 Dec, evening:** Round 2 for features is decided: C1 to C13 in [`CHANGES.md`](CHANGES.md), the reward system in
  [`REWARDS.md`](REWARDS.md), and what was left out in [`BACKLOG.md`](BACKLOG.md).
- **23 Dec, afternoon:** Round 1 is written up in [`FINDINGS.md`](FINDINGS.md), apart from the wrapping sweep, which is
  finishing. The two-step sign-up (S1) is built and reviewed twice; its fixes are being checked.
- **23 Dec:** Round 1 (investigate) started: performance and features first, then UX and UI once the
  timing runs are done. Sample accounts, server launcher and browser helper are in [`tools/`](tools/README.md).
- **23 Dec:** Phase 0 done. No open pull requests at the start; #676 (60 exercises, from another chat) opened
  during the run, so the exercise catalogue, icons and import names are left to it. `develop`'s Checks were
  green on the base commit. Opening a pull request runs checks only; nothing deploys from GitHub.

## Decisions that apply to every change

- Release notes: every change joins the pending **1.5.0**, which has not been deployed. Each pull request adds
  its bullet at its own place in `frontend/release.json` and `docs/RELEASE-NOTES.md`, so they merge in any order.
- Screenshots for pull requests go to the repository's permanent `pr-media` branch, in `app-review-2026-12-24/`.
- The full test suites run in GitHub's Checks, as `AGENTS.md` asks; locally only related tests run.
- Changes that the native app does not have yet are recorded in `mobile/PARITY.md` in the same pull request.

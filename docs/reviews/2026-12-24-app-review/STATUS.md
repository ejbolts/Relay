# Run log

Where this review stands, so a new session can continue from here. Base: `develop` at `6b2d36a1`
(pending 1.5.0; the live app was 1.4.2). Newest entry first.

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

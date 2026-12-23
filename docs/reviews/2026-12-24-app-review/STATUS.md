# Run log

Where this review stands, so a new session can continue from here. Base: `develop` at `6b2d36a1`
(pending 1.5.0; the live app was 1.4.2). Newest entry first.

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

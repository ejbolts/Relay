Documentation and test tools only; the app is untouched. Can be merged at any time, in any order.

**This branch is still being updated** while the review's other pull requests are being built. The last update sets every status in the change list.

## What changed and why

The app review asked for its findings, decisions and progress to live in the repository, so that a new session, or a person, can continue from here. Everything is in `docs/reviews/2026-12-24-app-review/`:

| File | What it holds |
| --- | --- |
| `CHANGES.md` | Every change: why, plan, when it is done, and its pull request. Start here |
| `FINDINGS.md` | What was found in experience, performance and features, with the evidence |
| `REWARDS.md` | The badge and border system as a whole |
| `BACKLOG.md` | Decisions for the owner, ideas for later, and what was decided against |
| `STATUS.md` | The run log |
| `tools/` | Sample accounts (new, regular, heavy, edge), a local server on a copy of them, and a check that finds text and buttons that break at phone widths |

## How it was checked

The tools were used throughout the review, against a local server with made-up accounts only. There are no addresses, credentials or real training data in the files; the sample password only exists in databases that the tools create.

## Risks

None for the app: nothing here is imported, built or deployed.

## Android and iOS

No effect.

Platforms: none (documentation and test tools)

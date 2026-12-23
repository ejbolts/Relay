# Working notes of the app review, December 2026

Not for merging and without a pull request: it only keeps the review's working files safe while the review runs, and is
deleted when it ends. The result is in `docs/reviews/2026-12-24-app-review/` on `feature/stoic-hamilton-f897y8`.

- `notes/`: briefs for builders and reviewers, debate papers (`r1`, `r2`), build and review reports and handovers (`r3`),
  pull request texts. Copy to `/tmp/relay-review/` to continue.
- `scripts/`, `patches/`: helpers and prototypes. Copy to `/tmp/relay-review/` as well.
- `scripts/restore.sh`: rebuilds the whole environment on a fresh machine; how to run it is in its first lines.
- `preview/`: the interactive preview's source; it belongs on a local branch that combines the review's pull requests.

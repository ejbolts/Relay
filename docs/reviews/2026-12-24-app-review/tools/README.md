# Review tools and working rules

How this review was run, so it can be repeated. Everything uses made-up accounts on loopback.
Never point any of it at a real database or a running installation.

## Setup

```sh
python3.12 -m venv .venv && .venv/bin/pip install -e '.[dev]'
(cd frontend && npm ci && npm run build)
.venv/bin/python docs/reviews/2026-12-24-app-review/tools/seed_accounts.py /tmp/relay-sample   # ~2 min
docs/reviews/2026-12-24-app-review/tools/serve.sh 8110            # http://127.0.0.1:8110
```

| Account | What it holds |
| --- | --- |
| `sample-new` | Nothing yet |
| `sample-regular` | 3 months: about 50 workouts, cardio, check-ins, a goal, a split, 4 friends |
| `sample-heavy` | 5 years: about 1,650 workouts, 700 records, photos, 36 measurements, 12 friends |
| `sample-edge` | Very long names, pounds, huge numbers, missing pictures, a workout in progress |
| `sample-admin` | The server's administrator |

Every password is `sample-data-only-1`. The sign-up invite code is `RELAY-SAMPLE`.

- `serve.sh <port> [checkout] [snapshot]` runs a checkout's **built** frontend and its backend on a
  private copy of the snapshot. Stopping it throws the copy away, so each run starts clean.
- `relay.mjs` opens the app in Chromium as a phone: `open({ port, account, device, cpu })`. `DEVICES`
  holds the layout sizes and densities; `CORE` the three sizes used for whole workflows.
- `new-worktree.sh <branch> <folder>` makes a worktree for one change from the latest `develop`.
- `measure/` in the repository root holds the timing tools; see its own README.

## The environment this review ran in

- A cloud machine with 4 cores and 16 GB, Python 3.12, Node 22, ffmpeg, and Chromium with a matching Playwright. Not a
  copy of the real server, so its times only compare before with after.
- **"Before" is an untouched build** of `develop` at `6b2d36a1` in a folder of its own, served by
  `serve.sh <port> <folder>`. "After" is the change's own worktree. Both use the same snapshot, on their own ports.
- **The sample data depends on the day it is made.** The same seed on another day gives other dates and streaks, so take
  "before" again after making a new snapshot. This review's was made on 23 December 2026.
- While the review is unfinished, `scripts/restore.sh` on the branch `feature/app-review-working-notes` rebuilds all of it
  on a new machine: packages, sample data, the "before" build and a worktree per open change.

## Checking for bad wrapping

`wrap-check.mjs` opens the app's screens, sheets, popups and menus as the sample accounts, resizes them
through phone widths and lists text and buttons that wrap, clip, overlap or spill. `wrap-measure.mjs` holds
the rules and `wrap-screens.mjs` the steps to reach each screen. It needs `serve.sh` running.

```sh
node wrap-check.mjs --list                                  # the screens
node wrap-check.mjs --port 8110 --accounts sample-regular --screens body --widths 320,360,390 --out /tmp/wrap
node wrap-check.mjs --port 8110 --accounts sample-regular --screens body --widths 320,360,390 --out /tmp/after \
  --baseline /tmp/wrap/wrap.json                            # only what a change fixed or broke
```

- Results: `wrap.md` to read, `wrap.json` with everything, `crops/` with a picture of each problem.
  `--shots 360,390` also saves whole screens. `--help` lists the other options.
- `--baseline` compares only the screens and widths both runs opened. "Not reached" states were not checked.
- One screen at three widths took under three minutes on a busy machine; a whole account took over an hour.
- `prompts` only works on a freshly started `serve.sh`. `finished` saves a workout, so restart after it.
- Look at the pictures before fixing anything. Usual false alarms: rows of chips that are meant to wrap,
  very short segments of the training-block bar, and long sentences of help text. The blur behind sheets is
  turned off for speed, so they look see-through in the pictures.
- It misses text that drops below its own tick box or icon while staying on one line.

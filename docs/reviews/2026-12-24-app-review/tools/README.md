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

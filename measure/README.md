# Performance measurements

The tools behind the performance rounds. They use made-up accounts only: never point them at a
real database or a running installation. Timings from different machines don't compare, so always
measure the old and the new build in the same session.

Needs Linux with cgroup v1 `cpu` and `memory` controllers, root, `openssl`, Node with Playwright's
Chromium, and the project's `.venv` (`pip install -e ".[dev]"`).

```sh
.venv/bin/python measure/server/seed.py /tmp/relay-heavy   # 9 accounts, ~1,340 workouts
node --test measure/web/edge.test.mjs                      # is the simulated link right?
(cd frontend && npm ci && npm run build)                   # in each checkout being compared
measure/compare.sh /tmp/out.jsonl before=<checkout> after=<checkout>
```

| Suite                      | Tool                        | What it reports                                                                          |
| -------------------------- | --------------------------- | ---------------------------------------------------------------------------------------- |
| `server`                   | `server/bench.py`           | 1, 3 and 5 apps opening at once: time until Home's reads have answered; workout save     |
| `first-poor`, `first-4g`   | `web/open.mjs`              | First visit, signed in, nothing cached: time until Home shows real data                  |
| `back-poor`, `back-4g`     | `web/open.mjs --visit back` | The same with the app opened before                                                      |
| `tabs`                     | `web/smooth.mjs`            | Frame rate, worst frame and long tasks moving between tabs, CPU slowed 4×                |
| `flaky`, `lost`, `dropped` | `web/flaky.mjs`             | Finishing a workout on a bad link: exactly one save, no live copy left, no false warning |

`web/reliable.mjs` checks correctness rather than speed: offline finishes, lost answers, two devices,
two accounts, waiting comments and whether every screen shows the new totals. It prints one line per
scenario; pick some with `--only`.

`SUITES="tabs server" ROUNDS=3 measure/compare.sh …` picks suites and repeats, and builds alternate.

`server/lock.py` keeps the machine in two lanes on separate cores: one timing run at a time, and
one build, test run or functional check at a time (`lock.py --work <command>`). Run everything
heavy through it. On a 4-core machine, fully loading the work lane moved the `tabs` suite by less
than 1 fps, with long tasks reading up to about a fifth higher and ranges overlapping, so take
final scores with the work lane idle.

- **Server caps** (`server/capped.py`): `prodcal` is a quarter of one CPU with 1 GB, like a small
  VM; `prodlike` is half of one CPU with 512 MB.
- **Links** (`web/edge.mjs`): `poor` is 400 kbps with a 400 ms round trip, `4g` 9 Mbps with 170 ms.
  Connection set-up is included, so a first visit reads about 1 s slower here than in the tables of
  the round 1 and 2 pull requests.
- **Downloads:** the browser trusts the link's test certificate, so its cache works as on a phone.
  Results from before that counted most files twice, once for the page and once for the offline
  worker: compare downloads only between runs of the same version of these tools.
- **Not covered:** the native app, which needs an emulator or a phone.

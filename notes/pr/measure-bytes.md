Can be merged on its own, in any order. Listed as B13 in the app review (#678).

## What changed and why

The tools behind the performance rounds counted most of a first visit twice. Their browser ignored every certificate error, and Chromium keeps no file from such a connection. So the page downloaded each file, and the offline worker downloaded it again. On a real phone the second one comes from the phone's own cache.

The browser now trusts the key of the test certificate only, so its cache works as it does on a phone. The certificate is made once per run instead of once per simulated link.

## Before and after

The same unchanged build of `develop`, one whole first visit of the sample account, until nothing was loading any more, measured with the old and the new tools:

| | Before | After |
| --- | --- | --- |
| Files downloaded | 315 | 196 |
| Of them, downloaded a second time | 123 | 4 |
| Kilobytes of files | 2,438 | 1,712 |

The app itself is not faster because of this: only the counting changes. `measure/README.md` now says that download numbers from before this change can't be compared with new ones.

## How it was checked

- `node --test measure/web/edge.test.mjs` passes (4 of 4).
- `open.mjs` (first visit and coming back), `smooth.mjs` and `flaky.mjs` run with the new tools; the finished workout was saved exactly once.
- In `reliable.mjs` the scenario with two accounts passes; the others were not run again.
- An independent reviewer repeated the measurement with the same result and recommends merging. The four files still asked for twice are the browser's own update check of the offline worker.

**To try it:** `node measure/web/open.mjs --app <port> --link 4g` against a local sample server, as described in `measure/README.md`.

## Risks

None for the app: nothing outside `measure/` changed, so there is no version change either. The bytes shown by `open.mjs` until Home is ready move by less than a tenth (638 KB before, 589 KB after, on a first 4G visit), because most second downloads happen after that.

## Android and iOS

Not affected.

Platforms: neither (development tools only)

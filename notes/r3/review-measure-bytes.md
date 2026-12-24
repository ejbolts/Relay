# Review: feature/measure-real-bytes (c5e52f61)

**Verdict: merge.** One sentence in the pull request text can be made stronger (below); nothing blocks.

## What I checked

- **The cause is right.** Only the browser's certificate setting differs between the two runs, and the second downloads disappear with it.
- **The cache now works as on a phone.** My own run of the whole first visit (settled page, unchanged base build): 196 requests, 192 different files, 1,712 KB, the same as tb.log.
  The four extra requests are not leftovers of the old fault: `/sw.js`, `/workbox-….js` and `/push-notifications.js` asked again five seconds later and answered **304 with 0 bytes** (the
  offline worker's normal update check), and `/push-notifications.js` once more with 485 bytes.
- **The trust is narrow.** `--ignore-certificate-errors-spki-list` names the key made for this run. It needs a user data folder, which Playwright always gives. `ignoreHTTPSErrors` is gone,
  so any other certificate would now fail the run instead of passing silently.
- **Nobody else is affected.** open, smooth, flaky and reliable all start their browser through `launch()`/`phone()`; no other file uses the old setting.
  One certificate per process is enough: every link is on localhost.
- **Runs:** `edge.test.mjs` 4 of 4; `open.mjs` first visit works with both versions; `reliable.mjs --only accounts` passes with the new tools (two accounts, 163 s). Prettier is happy with all files.

## The text in pr/measure-bytes.md

True apart from the table (which you replace) and two details:

1. "The bytes shown by `open.mjs` until Home is ready hardly move": measured 638 KB before and 589 KB after on a first 4G visit (static files 575 and 575). "Move by less than a tenth" is exact.
2. "`reliable.mjs` … Its scenarios were not run again" can become: "`reliable.mjs`: the scenario with two accounts passes; the others were not run again."

With the new numbers, one line under the table avoids a question: "The 4 left are the browser asking whether the offline worker changed; three of them download nothing."

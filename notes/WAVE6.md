# Since 25 Dec, 00:20 UTC (read after WAVE3, WAVE4 and WAVE5)

- The usage limit was renewed; the next stop is about 03:30 to 05:00 UTC. Commit and push after every working step; keep "done / left / next commands" at the top of your report in /tmp/relay-review/r3/.
- 52 pull requests are open (#677 to #728, list with branches in /tmp/relay-review/prs.txt); all merge in number order without a conflict. Before you hand back: `python3 /tmp/relay-review/merge-order.py --only none --pairs <your branch>` must list no conflict except with pull requests you name in "Merge #x first" and have merged into your branch. Release note lines: `note-anchor.py <worktree> "**Your bullet:**"`.
- **A clean merge can still crash.** #676 used a helper whose import #720 had removed; git said nothing. If you remove or rename an export, an import or a CSS class, search the other open branches for it.
- **What loads before Home is a budget now (D22).** All 52 together load 23 KB more before Home than today. New code that Home does not need at once must be loaded later (`lazyScreens.tsx`, dynamic import). Don't import a big module from `App.tsx`, `TodayScreen.tsx` or anything they import. Release note bullets: one or two short sentences.
- Never bring the "- 2.5 / + 2.5" buttons back. No `mobile/` source file may change, only `mobile/PARITY.md` and expected values in mobile tests that a shared rule changes.
- Popups must be readable at a glance: short sentences, the consequence of each button in a few words.
- At most about 60 tool calls until your first hand-back; use small scripts that do several steps in one call.
- **Release note lines (01:05):** every free place between develop's bullets is taken by an open pull request. Don't search with note-anchor.py any more (slow, and it finds nothing). Put your bullet **directly after the bullet of a pull request your branch already contains** (docs/RELEASE-NOTES.md and frontend/release.json, mind the comma), and check that release.json still parses. That merges without a conflict once the other one is in.

## Ports (25 Dec, after two mix-ups)
Before each run against a server check that it is yours: `ps -o args= -p $(lsof -ti tcp:<port> -sTCP:LISTEN)` must name your worktree. If your own server failed to start because the port was taken, your script would click in somebody else's data.

## Heavy commands wait in line (25 Dec, 02:42 UTC, after two restarts of the machine under load 60)
Start every heavy command (tsc, vite build, vitest, jest, pytest longer than some seconds, long browser scripts) as `/tmp/relay-review/heavy.sh <command>`: at most four run at once. Because it may have to wait, run it in the background and wait for its notification. Servers and quick commands go without it. Keep servers to the ones you use right now.
- heavy.sh is first come first served since 03:05 UTC. Never wrap something that only waits (`when-free.sh`, `lock.py`, a loop for a server) in it: that holds a place while nothing runs. Timing: `lock.py` without heavy.sh. eslint, prettier and single small test files (< 20 s) go without it.

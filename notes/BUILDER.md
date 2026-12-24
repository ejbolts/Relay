# Extra rules for builders and fixers

- Work only in the worktree and branch you were given. Commit often with clear messages; end each commit message
  with these two lines:
  ```
  Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W
  ```
  Never put a model identifier anywhere else in a commit, comment, PR or doc. Do not push or open a PR: the lead does.
- Production quality: match the surrounding style, naming and comment density; handle empty, loading and error
  states; respect reduced motion; labels and keyboard use; touch targets at least 44x44. No unrelated changes, no
  leftover debugging, no new dependency unless the task says so.
- Read the code around what you change first; reuse existing components, tokens and helpers instead of new ones.
- Tests: add or update tests for the behaviour (Vitest beside the source; pytest in `backend/tests`). Run them and
  the related ones locally, plus `npx tsc -b`, `npx eslint <files>`, `npx prettier --check <files>`, `npm run build`
  in `frontend/`; `ruff format --check backend` and `ruff check backend` for Python. If you touched a module the
  mobile app imports (grep `mobile/src` for it) also run `npm run typecheck` in `mobile/` and its related Jest tests.
- User-visible change: add one bullet to `changes` in `frontend/release.json` and the same bullet in the 1.5.0
  section of `docs/RELEASE-NOTES.md`, at the anchor position your task names (after that exact existing bullet, so
  that several pull requests merge without conflicts). Keep version 1.5.0. Style: short, plain, what the user gets,
  like its neighbours. Update README.md or docs/TECHNICAL-REFERENCE.md in the same change where they become outdated.
- If the web now behaves differently from the native app in a ported area, add a line to `mobile/PARITY.md`.
- Verify in the running app: build, then serve YOUR worktree with
  `/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/serve.sh <port> <worktree>`, and drive the change from
  start to finish with relay.mjs at 360x780, 390x844 and 440x956, look at the touched screens at every other size in
  the brief and at widths 320-440 in steps of 10 (no bad wrapping, no sideways scroll), once at 1440x900, in light and
  dark (`context: { colorScheme: 'dark' }`), with every sample account it affects, and with no new console errors.
  Compare with the base (`/home/user/relay-base` on another port) in the same state and save before/after
  screenshots at the three core sizes in `/tmp/relay-review/media/<your-name>/`, named as in the brief with
  `before`/`after` in the state part.
- Your final message: what you built, files touched, commands run with results, evidence paths, what a reviewer should
  attack, and anything you could not verify. Be honest about gaps.

# Set-up for every builder (lead's defaults)
- Create your worktree: `/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/new-worktree.sh <branch> /home/user/wt/<folder>` (FULL path) →
  `/home/user/wt/<folder>` from the latest `origin/develop`, with node_modules and .venv linked. (Restore
  `backend/gym_video_logger.egg-info` with `git checkout --` if an install touches it.)
- Read your entry in `/home/user/Relay/docs/reviews/2026-12-24-app-review/CHANGES.md`, then the proposal and BOTH
  challenges named in your task: where they differ, the entry in CHANGES.md and your task text decide.
- Release bullet: `**Topic:** sentence.` placed directly after the anchor bullet named in your task, in both
  `frontend/release.json` and the 1.5.0 list of `docs/RELEASE-NOTES.md`. Do not touch other bullets, the version or the title.
- PARITY.md line only where the web now differs from the native app; add it as a new row/line in the matching table, not
  at the very end of the file, so that several PRs merge.
- Before/after screenshots at 360x780, 390x844 and 440x956 (deviceScaleFactor 3), saved as PNG in
  `/tmp/relay-review/media/<folder>/`, cropped only if the change is a small part of a long page. For motion also a short
  looping GIF (max 360 px wide, under 2.5 MB) from a real recording.
- The machine is shared by several agents (4 cores): one build or browser at a time, always `taskset -c 2,3`, no needless
  repeats. Timing only through measure/server/lock.py.
- Write your report to `/tmp/relay-review/r3/<folder>.md` as well (what changed, files, commands and results, evidence,
  known gaps, a draft of the PR text: What changed and why / How it was verified and how to try it / Risks / Android and iOS
  (label "Suggestion, not tested on Android/iOS") / Platforms: line).

# mobile/PARITY.md: your own place (added 23 Dec, applies to everyone)
Several pull requests that add a line at the same spot conflict. So: do NOT add to "## Known gaps" (only sign-up and the
unlock popup have a line there) and do NOT edit the Areas table (only sign-up and the weekly review do). Put your bullet in
"## Differences by design" directly after the bullet named in your task, starting `- **<Topic> (not in the app yet):** …`
when it is a gap, or `- **<Topic>:** …` when it is a real difference. If your change reaches both apps through a shared
module, mention that in the PR text instead; no line is needed unless something differs.

# Before you call it done
- Logger changes: run /tmp/relay-review/b-browser/bench.mjs (tick, add set) base against yours, taking turns, through the
  timing lane; report both. No layout effect without a dependency list.
- Dead code you replace goes away in the same change; no new rules in styles.css.
- `git diff --stat origin/develop` shows only files your change needs.

# Wrapping check
`/tmp/relay-review/r1/a-wrap.md` lists 49 known problems (screen, widths, cause with file and line, simplest fix) and has a
table with the command per screen. Every change that touches a screen runs wrap-check.mjs for that screen at
320,344,360,390,412,440 with `--baseline /tmp/relay-review/a-wrap/baseline.json`, on its own port, and reports what moved to
Fixed and that New is empty (look at the crops). Do not sweep other screens.

# Native app (24 Dec, applies to everyone)
`mobile/` source files may not change, not by one line. If a shared rule needs help there, solve it in the shared module. Expected values in `mobile/` tests may change only when a shared rule changes them; list those files in your report.
Pictures: put them in /tmp/relay-review/media/<change>/ as before; the lead publishes them.

# Commit often (24 Dec, applies to everyone)
A usage limit can stop you in the middle of a step. Commit after every step that builds, at least every 30 minutes, and push. When told to stop: commit, write /tmp/relay-review/r3/handover-<change>.md (what is done, what is next, exact commands), stop your servers, hand back.
- Pictures and logs never go into r3/ (it is backed up to git): media/ or your own folder.

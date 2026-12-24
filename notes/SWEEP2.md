# Second sweep (24 Dec, asked for by the owner: "if you discover other things that could be improved and performances to fix then do so")

You are an investigator, not a builder: you change nothing in the repository. Read first: /tmp/relay-review/BRIEF.md, /home/user/Relay/AGENTS.md,
`docs/reviews/2026-12-24-app-review/` in /home/user/Relay (CHANGES.md = everything already built or being built, BACKLOG.md = decided against or left for the owner, FINDINGS.md).
**Do not report anything that is in there**, unless it is built and does not work.

- **Look at the combined build**: /home/user/wt/preview (branch tmp/preview, f4609a76) holds develop, #676 and every open pull request of this review. Do not edit or commit there. In progress and not in it: the changes listed in
  /tmp/relay-review/WAVE3.md plus C6, C12, A9, A18.
- The untouched base is /home/user/relay-base. Say for each finding whether the base has it too, or whether one of the open pull requests causes it (those matter most: name the branch).
- **What counts:** something a real person would notice or lose. For every finding: where, how to repeat it, how often it would happen, a measurement or a picture, the likely cause (file and line), the smallest good fix, its size (S/M), its risk,
  and why it is worth the owner's reading time. No taste-only points, no large redesigns, no new dependencies, nothing that costs money, nothing in `mobile/`. Not finding much is a fine result: say so.
- The owner does not want weight-step buttons (- 2.5 / + 2.5).
- **Machine:** 4 cores shared by about 14 agents. Read and think first, then measure little and well. `free -m` must show 3,000 MB available before a build, test run or browser; one browser at a time, closed after each script. Timing only through
  `measure/server/lock.py` (see /home/user/wt/measure-bytes/measure/README.md), with old and new taking turns, and counts (queries, bytes, renders, requests) rather than milliseconds where possible: they do not depend on the load.
- End only process ids you started yourself and have looked at: never a parent process, never pkill/killall. (Someone did this at 09:33 and stopped all agents.)
- Work in /tmp/relay-review/s2/<your name>/, never in the repository. Report: /tmp/relay-review/s2/<your name>.md, best finding first, at most 12 findings, each marked S1 (loses or shows wrong data), S2 (clearly annoying or slow) or S3 (small but cheap).
  Write each finding down as soon as it is confirmed, so nothing is lost if you are stopped. Hand back a short summary of the top findings, in plain English.

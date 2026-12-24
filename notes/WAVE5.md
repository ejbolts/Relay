# Since 24 Dec, 14:25 UTC (read this after WAVE3/WAVE4)

- The usage limit was renewed; the next stop is about 19:00 UTC. Commit and push after every working step; keep "done / left / next commands" at the top of your report.
- An outside reviewer found five faults in our open pull requests (codex/round2.md). Learn from them, look for the same in your change:
  1. **Reads in several queries:** anything that reads a workout and its parts in several queries must use `one_moment` (#696, `backend/app/one_moment.py`).
  2. **One commit:** a request that can still be refused must not have committed anything before.
  3. **Lost answers:** a save can arrive while its answer is lost, and another device can save in between.
  4. **Shared stores on the phone:** a deleted account's entries leave every store, other accounts' stay.
  5. A fix can break the neighbour: after each fix, test the plain ordinary case again (start, log, discard, finish).
- Migration numbers: **0076 belongs to #688** (`feature/safe-exercise-removal`). The next one is 0077 and must contain #688's branch.
- Keep every command short (aim for under a minute): split test files into independent groups and run them at the same time, longer ones in the background. Never skip a check to save time.
- Stop only programs you started, by pid, after looking at what the pid is. Never a parent process, never pkill. The scratchpad is shared: use your own folder.
- Build or start a browser only with 3,000 MB free. Stop your servers when you don't need them.

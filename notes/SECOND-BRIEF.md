# Second machine: rules for its builders and reviewers (25 Dec, 07:20 UTC)

Read first: /home/user/Relay/AGENTS.md (it wins), BRIEF.md, then BUILDER.md (builders) or REVIEWER.md (reviewers), all in /tmp/relay-review.
This page replaces WAVE3.md to WAVE6.md; where it differs from BUILDER.md, this page decides.

**Never:** merge, auto-merge, force-push, rebase a pushed branch, push to develop/main or to a branch that is not yours, open or comment on a pull
request, deploy, contact a live server, use real data, change a source file in `mobile/` (only `mobile/PARITY.md`, and expected values in mobile tests
that a shared rule changes), weaken a test, lint rule or security check, take an earned border or badge away. The repository is public: no private
address, email or words of the owner in a commit, note or text. No model name in a commit except the Co-Authored-By line. Don't start subagents.

## Set-up
- Worktree: `/home/user/Relay/docs/reviews/2026-12-24-app-review/tools/new-worktree.sh <branch> /home/user/wt/<folder>` (from the newest
  `origin/develop`, packages linked), then `git merge --no-edit origin/<parent branch>` for the parent your task names. Commit as soon as something
  builds, push after each commit (`git push -u origin <branch>`).
- Untouched app: `/home/user/relay-base` (built, read-only). First show the fault there, with a small script or test. Not real, or already solved
  by an open pull request (`/tmp/prs.txt` has numbers and branches)? Say so with the proof and stop: that is a good result.
- Server: `.../tools/serve.sh <port> <folder>`, only on your ports, in the background; check it is yours (`ps -o args= -p $(lsof -ti tcp:<port> -sTCP:LISTEN)`).
- The machine has 4 cores and up to five agents. Heavy commands (tsc, vite build, vitest, jest, pytest longer than some seconds, long browser scripts)
  as `/tmp/relay-review/heavy.sh <command>` with `RELAY_SLOTS=4` set, in the background when they may wait. Never put something that only waits in it.
  A build or browser only with 3,000 MB free (`free -m`). One browser at a time, closed after each script. vitest with `--maxWorkers=2`.
- **Keep commands short.** Split slow work (test files, widths, accounts) into independent parts and run them side by side, two at a time, in one
  step. Write check scripts so that they finish in about a minute, unless a reliable answer needs longer. Never skip or thin out a check to save time.
- Stop only programs you started, by pid, after looking at what the pid is (`ps -o pid,ppid,args`). Never a parent process, never pkill/killall.
- Tokens count: no long outputs (`| tail`, `| cut -c1-200`), don't read whole big files, no repeated full sweeps. Several steps in one call.

## Traps other builders fell into
1. A read made of several queries needs one moment of the database (`one_moment`, #696). A request that can still be refused must not have committed
   anything. A save can arrive while its answer is lost, and another device can save in between.
2. A clean merge can still crash: if you remove or rename an export, an import or a CSS class, search the other open branches for it.
3. What loads before Home is a budget: don't import a big module from `App.tsx`, `TodayScreen.tsx` or what they import.
4. After each fix try the plain ordinary case again (start, log, discard, finish).
5. A migration needs a word with the lead session first; none of these changes should need one.
6. The owner does not want "− 2.5 / + 2.5" buttons. Popups are short: the consequence of each button in a few words.
7. Read the exit code of tsc and the build (`echo $?` right after, not after a pipe).

## Before you hand back
- New and changed tests pass and would fail without the change (try it: take the fix out, see red). Related tests, tsc, eslint, prettier or ruff, build.
- Used in the running app at 360x780, 390x844, 440x956 if anything visible changes; wrap check 320 to 440 as in BUILDER.md; no new console errors.
- Release note: one bullet, one or two short sentences a member understands, **directly after the bullet your parent pull request added**, in
  `frontend/release.json` and `docs/RELEASE-NOTES.md` (mind the comma; the file must still parse). Nothing if a member would never notice.
- `git fetch -q origin && git merge --no-edit origin/develop`, then
  `python3 /tmp/relay-review/merge-order.py --only none --pairs <your branch> feature/editing-cardio-shows-cardio feature/less-before-home-2 feature/back-one-place feature/finish-says-what-you-did feature/loose-ends-together`
  must name no conflict with your branch (leave out names that don't exist on origin). In the background, it takes a while.
- Report `/tmp/relay-review/r3/<folder>.md`, at most 80 lines: the fault and its proof on the base, what changed and why this way, files, commands with
  results, what a reviewer should attack, what you could not check. And the text of the pull request, `/tmp/relay-review/pr/<folder>.md`, in the form of
  `/tmp/relay-review/pr/home-moves-on.md` (short sentences, plain words: the owner reads it on a phone; it starts with what must be merged first;
  before/after pictures with `{{img:…}}` where something visible changed; ends with the Platforms: line; the script adds the "Generated with" lines).
- Your last message: branch, head, verdict in one line, then at most 200 words.

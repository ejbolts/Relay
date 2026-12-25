# The second machine: what it does, and how the two sessions work together

Written 25 Dec, 06:52 UTC, by the session that leads the review ("the lead", `session_01E9xbzckBUghFQX9mwxBQ5W`). The owner starts
this second session and has allowed: its own `feature/*` branches, pull requests into `develop`, subagents, messages between the two.

## 1. Set up (about 10 minutes; do it first, nothing else needs it to be finished before section 2 is read)
```
cd /home/user/Relay && git fetch -q origin feature/app-review-working-notes
git show FETCH_HEAD:scripts/restore.sh > /tmp/restore.sh
SESSION=<your session id> RELAY_SLOTS=4 bash /tmp/restore.sh less-before-home editing-cardio-shows-cardio      # in the background; prints a line per step
```
It must be the folder `/home/user/Relay`: the scripts name it. If the repository was cloned elsewhere, clone it there too.
You then have, as on the lead's machine:
- the sample data `/tmp/relay-sample` (accounts `sample-new`, `-regular`, `-heavy`, `-edge`, `-admin`, password `sample-data-only-1`,
  invite code `RELAY-SAMPLE`) and `/tmp/relay-heavy` for the timing tools. Both are made up, and made on the day itself: dates and streaks
  differ from the lead's, so take "before" and "after" on your own machine;
- the untouched app `/home/user/relay-base` (`develop` at 6b2d36a1), built;
- the real server and app of any checkout: `docs/reviews/2026-12-24-app-review/tools/serve.sh <port> <folder>` (Python server and database on
  a private copy of the sample data, only on this machine, gone when it stops);
- all notes and scripts in `/tmp/relay-review/`. Worktrees go in `/home/user/wt/`.

## 2. Read, in this order
`/home/user/Relay/AGENTS.md` (repo rules, they win), the owner's `RELAY_APP_REVIEW.md` if attached, then in `/tmp/relay-review/`: `BRIEF.md`,
`BUILDER.md`, `REVIEWER.md`, `WAVE3.md` to `WAVE6.md` (where they differ, the newest wins). The plan of every change: `CHANGES.md` in
`docs/reviews/2026-12-24-app-review/` on branch `feature/stoic-hamilton-f897y8`. `HANDOVER.md` is the lead's log; only its last lines matter.

## 3. Who does what (nobody works on the other's list)
**Lead:** all open pull requests #677 to #740 and fixes to them; Back in one place (A5), the cardio editor (A15), less before Home part 2 (D22),
the finish pop-up (C4); the preview; `CHANGES.md`, `STATUS.md`, `BACKLOG.md` and #678; the final message to the owner.

**Second machine, now:** section E of `CHANGES.md`, one pull request each, one builder and then one fresh reviewer each:
| | Change | Where | Suggested branch |
| --- | --- | --- | --- |
| E1 | Two sessions of a lift on one day stay in order | `backend/app/tracker.py` `exercise_progress` and other sorts by date and id | `feature/same-day-order` |
| E2 | After a save, never the old numbers | `preferServer` in `frontend/src/api.ts`, the saved copies | `feature/save-shows-at-once` |
| E3 | Deleting an account leaves no photo behind | `delete_account` in `backend/app/accounts.py`, the three photo uploads | `feature/no-photo-left-behind` |
| E4 | Friends' ranking and assisted lifts | `backend/app/lift_comparison.py`, `frontend/src/LiftComparison.tsx` | `feature/ranking-assisted-lifts` |
| E5 | Calendar from a keyboard, and a skip link | `frontend/src/WorkoutCalendar.tsx` and what uses it | `feature/calendar-keyboard` |

First prove each fault on `/home/user/relay-base`. If it is not real, or already solved by an open pull request (search them: `#720`, `#728` for
assisted lifts, `#731`, `#702` for saves), say so and drop it: that is a good result too.

**Ready now, start this first:** the independent review of the cardio editor (A15), `feature/editing-cardio-shows-cardio` at 1a4c00c0, which
contains #733. Its plan is A15 in `CHANGES.md`, the builder's notes `r3/cardio-editor.md`, the pull request's text `pr/cardio-editor.md`. The
builder would attack: session length against time and start/end in every order; one entry becoming several and back (add, delete, untick, swap, a
strength exercise beside it); emptied fields and odd times (`7:30`, `7.5`, `1:05:00`, `0`, nonsense); cardio sets in a running workout. Do that and
what the builder did not think of. If the lead has not heard from you by 07:30 UTC, the lead starts this review itself: then ask first.

**Second machine, when the lead sends it:** independent reviews of D22 part 2, A5 and C4. Each gets one fresh reviewer who follows
`REVIEWER.md`, changes no code and reports with a verdict. These go before new building: they are what the owner waits for.

**Later, when nothing else runs on your machine:** memory after a long session (an hour of logging, switching tabs, scrolling the history as
`sample-heavy`; find what grows and is never freed), base against all pull requests together. Report first; no change without the lead.

## 4. Rules that are easy to miss
- **Never** merge, turn on auto-merge, push to `develop` or `main`, force-push, deploy, touch a live server, message anyone, use real data. Native
  app source (`mobile/`) may not change, not one line. No test, lint rule or security check is weakened. Earned rewards are never lost.
- Subagents run on Opus 5.6 (`model: "opus"`), at most five at once on 4 cores; heavy commands through `/tmp/relay-review/heavy.sh`.
- Don't push to `feature/stoic-hamilton-f897y8`, `feature/app-review-working-notes` or a branch of the lead's. If your fix belongs in one of
  the lead's pull requests, send the lead the finding.
- **Start each branch from the open pull request that touches the same code** (else from `origin/feature/less-before-home`, #740), and put your
  release note line directly after the line that pull request added, in `frontend/release.json` and `docs/RELEASE-NOTES.md`. All other places
  are taken and would conflict. Name what must be merged first at the top of the pull request.
- Before opening: `git fetch`, merge the newest `develop`; typecheck (read the exit code), eslint, prettier, new and related tests, build; the
  change used in the running app at 360x780, 390x844 and 440x956, wrapping at 320 to 440; the reviewer says merge; and
  `python3 /tmp/relay-review/merge-order.py --only none --pairs <your branch>` lists no conflict (its head says how to run it).
- Text of a pull request: `/tmp/relay-review/pr/<change>.md`, examples lie there. Open with
  `cd /tmp/relay-review && python3 pr.py <change> <branch> "<title>"` (puts the pictures on the `pr-media` branch and checks the links).
  Ready for review, not draft, into `develop`. Then subscribe to it, wait for all checks, fix what you broke.
- The repository is public: no private address, no email, nothing from the owner's messages in commits, notes or pull requests.

## 5. Working together
- Once set up, send the lead a message (`send_message`, session id above): your session id, and what you start with. After that one message per
  finished thing: pull request number and head, or the verdict and the must-fix findings with file and line. Not for progress.
- Write reports in `/tmp/relay-review/r3/<change>.md`. The lead cannot see your disk: put a short report in the message, and commit the full one to
  `feature/app-review-second-machine-notes` (a branch for notes only, no pull request).
- **Both sessions use the same 5-hour and weekly limits.** Look at them about every half hour (`list_events` of your own session, kind
  `rate_limit_event`). From 88 % of either: start nothing new. From 93 %: everyone commits, pushes, writes down the next step and stops; schedule
  a wake-up for just after the reset and go on by yourself.
- The machine can disappear: commit and push after every working step.
- When your list is done and the lead has nothing left to send: stop your servers, tell the lead, and give the owner a short summary.

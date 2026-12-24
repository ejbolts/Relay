# Third wave of builders (from 24 Dec, 09:20 UTC)

Read first, in this order: BRIEF.md, BUILDER.md (both in /tmp/relay-review), /home/user/Relay/AGENTS.md, your row in ANCHORS.md, your entry in
CHANGES.md, the named section of the proposal, and what BOTH challenges say about that section (grep its number and title in
r2/<a|b|c>-challenge-1.md and -2.md). Where they differ: this file, then CHANGES.md, decide.

General, on top of BUILDER.md:
- Create the worktree with new-worktree.sh. "Stacked on X": right after that, `git merge --no-edit origin/<X's branch>`; the PR will say that X goes first.
  Never rebase or force-push. Push your branch (`git push -u origin <branch>`) after each commit. No pull request, no comment on GitHub.
- Usage limits: commit at least every 30 minutes. If told to stop: commit, push, r3/handover-<folder>.md, stop servers, hand back.
- Token use counts: no long outputs into your context (`| tail`, `| cut -c1-200`), do not re-read whole files, no repeated full sweeps. One good script run
  beats five looks. A small change deserves a small check; a risky one a hard check.
- `cardioFormRef.current?.scrollIntoView` in CardioScreen.tsx makes an existing test end with an uncaught error; #692 has the one-line guard
  (`scrollIntoView?.(`). Add the same line only if your related tests run that file.
- The owner does NOT want weight step buttons (− 2.5 / + 2.5) in the logger. Never bring them back. SetEditorTools.tsx and weightSteps.ts are gone.
- Report r3/<folder>.md: at most 120 lines, with the PR text in the final form (short sentences, plain words; owner reads it on a phone), the list of the best
  picture pairs, and "what a reviewer should attack".

- At 09:33 everything stopped, most likely because an agent ran `kill` on the parent of its own shell, which is the program all agents run in. Stop only process ids you started yourself and have looked at (`ps -o pid,ppid,comm -p <pid>`): never a parent, never `pkill`/`killall`, never a pattern that can match more than your own server. Before a build, a test run or a browser: `free -m` must show at least 3,000 MB available, otherwise wait a minute. One browser per agent, close it after each script; vitest with
  `--maxWorkers=2`. All servers are gone after a restart: start your own again. Commit as soon as something builds; uncommitted work was saved in /tmp/relay-review/wip/<folder>.patch.

- A new server file with an APIRouter must be added to the list in `.github/scripts/select_checks.py` (then `python3 -m unittest discover -s .github/scripts -p 'test_*.py'`), or every check of the pull request fails.

| Change | Branch | Folder | Stacked on | Ports (yours, base) | Proposal section |
| --- | --- | --- | --- | --- | --- |
| C13 | feature/weigh-in-check | weigh-in | – | 8371, 8372 | c 14 |
| A13 | feature/body-history-look | body-history | C11 feature/kinder-weekly-review, C13 | 8371, 8372 | a 15 (body part) |
| A12 | feature/missed-day-plan | missed-day | – | 8373, 8374 | a 14 |
| C4 | feature/finish-popup-says-more | finish-popup | A1 feature/safe-exercise-removal, A12 | 8373, 8374 | c 4 |
| A10 | feature/cardio-without-signal | cardio-offline | – | 8349, 8350 | a 10 |
| A15 | feature/cardio-editor | cardio-editor | A3 feature/bigger-set-rows | 8349, 8350 | CHANGES.md only |
| A11 | feature/popups-wait-for-home | popups-wait | C3 feature/keep-unlocked-rewards | 8351, 8352 | a 13 |
| B9 | feature/small-photos-small-faces | small-faces | – | 8353, 8354 | b 10, 11 |
| C7 | feature/first-workout-counts | first-workout | A3 feature/bigger-set-rows | 8355, 8356 | c 7 |
| C8 | feature/one-number-one-meaning | one-number | C7 | 8355, 8356 | c 8, 9 |
| B2 | feature/quicker-live-taps | live-taps | A3 feature/bigger-set-rows | 8357, 8358 | b 2 |
| B10 | feature/tick-redraws-one-exercise | tick-one | B2 | 8357, 8358 | b 2 and b-challenge-2 §2 |
| C10 | feature/warn-before-reward-loss | edit-warning | C2 feature/rewards-allow-rest | 8359, 8360 | c 11 |
| A5 | feature/back-one-place | back-one-place | A4 feature/back-closes-menus, A9 feature/keep-unsaved-split | 8361, 8362 | a 3 |
| A14 | feature/menus-alike | menus-alike | A3, A4 | 8363, 8364 | a 15 (menus part) |
| A17 | feature/pages-in-one-piece | page-wraps | – | 8375, 8376 | r1/a-wrap.md |
| C5 | feature/next-reward | next-reward | C6 feature/rewards-for-years | 8365, 8366 | c 5, c-rewards-design E |

## Notes per change
- **C13.** Bullet after "Exports"; PARITY after "Chart zoom". Rules in a pure shared module (`frontend/src`), used by web only for now. The question is asked once, beside the
  field or as the app's own dialog, keeps what was typed, and never blocks. First check-in, long pause (months), pounds typed as kilos, a goal that is a range, keeping. Health rules: no
  praise for speed, no confetti, no reward; a goal below a healthy weight must not be celebrated.
- **A13.** Bullet after C13's. `movedTowardsGoal` already exists in `bodyMeasurementHistory.ts` on C11's branch: use it. B1's branch (feature/no-false-empty) also touches Body: merge-tree with it must stay clean.
- **A12.** The server already sends `missed_days`. Old releases must keep their queue. A9 (split editor) and #680 touch neighbouring code: merge-tree with both.
- **C4.** Ends the popup's jump when the server answers. B8 (#682) changes how awards are counted: merge-tree. The user cares about this popup: compare two layouts at 320 to 440 px before choosing.
- **A10.** r3/sign-out.md line 24 and #693 say how the queue behaves at sign-out: cardio in the queue must be treated the same. Sending twice, closing the app, two accounts on one phone, a refused session.
- **A15.** Everything that could be edited still can. The same editor and save.
- **A11.** Also fix: a weekly review that was already seen opens again when the answer is slow (`appNotices.ts:45` gives up after 4 s and treats "unknown" as "not seen"; `App.tsx:2640` does not wait for the notices). C11 #679 changes the review itself: merge-tree.
- **B9.** Bytes measured before and after with the browser's own network log. Animated profile photos keep moving. A share card and a notification still work offline.
- **C7.** Bullet after A3's ("Set rows"). Owner's earlier choices stay: the first set of a new exercise is a warm-up; no default rest.
- **C8.** Bullet after C7's. One test per pair: same data, same number. Do not rename things people know.
- **B2, B10.** Read r2/b-challenge-2.md §2 (corrections to the proposal) first. Old and new take turns through the timing lane; no claim that is not clearly apart. If nothing is clearly
  faster, say so and hand back: a refused speed change is a good result.
- **C10.** Inside the save the server already does. An ordinary edit may not get slower (measure sample-heavy). Older clients that send no new field must still be able to save (additive API). See border_impact.py for the delete case.
- **A5.** Read r3/back-menus.md (its notes for A5) and r3/unsaved.md. Every way must be scripted, before and after.
- **A14.** Same items, same order. Bullet after A4's own bullet ("Rest days" is taken). Small.
- **C5.** Starts after C6's review.
- **A17.** The wraps of the exercise page, cardio screens and Body from r1/a-wrap.md that no other entry fixes, plus problem 35 (friend requests: "Ellis Fa…", "Asked 23 / Dec 2026"). Release bullet: the last
  one, directly after "Small changes". `WholeParts.tsx` exists on A16's branch (feature/profiles-in-one-piece) and similar helpers on A8's (#692): read them, prefer plain CSS; if you need the same component, stack on
  the branch that has it and say so. B1 (#699), A6 (#698) and C11 (#679) touch the same screens: merge-tree with them must be clean. Notes may be in r3/notes-for-a17.md.

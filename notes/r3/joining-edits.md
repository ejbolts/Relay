# D20 Joining Train together never drops an edit

Branch `feature/joining-keeps-edits`, worktree /home/user/wt/joining-edits, on develop + #713 (brings #682, #686, #696). PR text: pr/joining-edits.md. Pictures: media/joining-edits/. Scripts: /tmp/relay-review/joining-edits/ (t1 to t5, look, wrap, poll; `serve.sh` starts base on 8395 and mine on 8496).

**Done:** everything in the task. **Left:** a review; the lead opens the pull request. **Next commands:** `bash /tmp/relay-review/joining-edits/serve.sh`, then `node t2.mjs 8496 <case>` (failthensave, lost, conflict, latest, left, late, typed, slowjoin, nolive, ended, offline, refusedjoin, leave, closed, plain), `t3.mjs` (border question), `t4.mjs` (partner's correction).

Checks on the final code: tsc, eslint, prettier; 97 web tests in 6 files; mobile typecheck and 167 tests in `src/features/train`; no conflict with any open pull request (57 branches). Wrap: both messages on two lines at 320 to 440 px. The full wrap-check.mjs was not run: only a message is new on screen.
Run in the app on the final build: failthensave, latest, closed. The other cases ran on earlier builds of this branch, before the wording changed and the popstate block moved two lines.
Joining without changes was not timed properly: one run each, 1.9 s on develop and 1.2 s here, on a busy machine.

## The fault on develop (seen in the running app, two accounts)
| Order | develop |
| --- | --- |
| Live workout running, edit saving, link opened, save fails | typed 77.5 gone, no message; stored workout unchanged |
| The same, save works | saved, but the app steps back out of the live workout it had just opened |
| No live workout, save fails | start sheet lies over the lost-looking editor; its Start closes the editor (from the code) |
| Typed, not saved, link opened | "Discard changes?"; joined only once the editor is closed |
| Partner's reps 8 -> 9 (answer lost) -> 8 | their workout keeps 9, nothing said |

## How it works now
- `completeTrainJoin` (App.tsx): if the open editor holds changes or is saving, `trainJoinWaiting` is set and a toast says why. Otherwise `openTrainSession` at once, as before.
- An effect opens the session when the editor has closed (saved, discarded, other version chosen, deleted). If the session ended meanwhile nothing opens, and the editor goes back where it was opened.
- A save that fails or is refused while a session waits shows the editor again (the way #713 does for "Keep editing").
- `unsavedEdit` ref: the logger tells the app whether it holds changes. The guard could not be asked without opening its question.
- Link over an unfinished edit: the popstate handler takes the invite and steps back over the link's entry, so the editor stays.
- `PartnerWorkoutSync`: a request without an answer is repeated as it was, then the later edits follow against it.

## Why waiting, and not the editor kept behind the session
One panel shows either the editor or the live workout, with about 25 places that ask which. Two panels at once would touch all of them. Waiting needs one flag and shows nothing unexpected.

## Not changed, for the lead
- A failed edit you left (toast "your entries are still here") is still dropped by Start on Home or by opening another workout's editor (`startWorkout`, `editWorkout`). From the code, not run. Not joining, so left alone.
- On develop, leaving an unchanged editor with the browser's Back keeps `editingWorkout` set, so Resume on Home would show that editor (from the code).
- No push notification leads to a join: they open `#log`, `#history` or Social. If the notification reloads the page, an open edit is lost as with any reload.
- Closing the app during the save: typed numbers live only in memory, as before.

## What a reviewer should attack
- Two quick joins; a join while the "Discard changes?" question is open; Back and Forward after a link was opened over an edit.
- The save answering in the same moment as the link is opened (`history.back()` twice).
- #702 and #723 rewrite the lines below the new block in `restoreNavigation`.

## By mistake
Two runs (00:43 UTC) went to the set-rows server on 8396: two workouts "Fix me 9rfp"/"Fix me zdcx", its workout in progress replaced and a Train together session on its private copy of sample-regular. Told the lead. That server is gone since the restart at 01:19.

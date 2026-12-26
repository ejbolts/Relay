# Count cardio on Home when there are no workouts

Pictures for [#761](https://github.com/ejbolts/Relay/pull/761), with its full text.

**Merge #733 first**, and what #733 needs before it (#694, #712, #724, #727 and theirs). Its commits are in this branch, so until then its changes show up here too. #760 is in this branch as well: without it, one server test fails with the newest FastAPI, whatever a pull request changes. Found by an outside review of #733.

## What changed and why

Someone who only has cardio saved by an older version, without a workout, saw "0 workouts" on Home and nothing about cardio. Training showed the same session. Home took an empty list of workouts to mean no cardio. Now it counts what the week really holds.

- **Home counts cardio on its own,** with or without workouts beside it, and each session once.
- **0 means 0.** The count appears once the workouts and the server's figures are both there. Until then the card says it is loading, and "–" if either could not be loaded. Before, it could say 0 or a number that was too low.
- **The only workout, deleted:** while Undo is showing, Home still said "1 workout". Now it says 0, and 1 again after Undo.
- **The weekly review** was only offered after a week with a workout. A week with only cardio saved on its own now gets one too.
- **Training** said "Your log is empty" under "1 cardio logged". It says "No workouts yet" there now, and still "Your log is empty" when there is nothing at all.

## Pictures

| Before | After | Weekly review, new for this account |
| --- | --- | --- |
| <img width="250" alt="Home before: This week says 0 workouts, with a 2-week streak. Sample account." src="before-home.jpg"> | <img width="250" alt="Home after: This week says 0 workouts and 1 cardio, with a 2-week streak. Sample account." src="after-home.jpg"> | <img width="250" alt="Weekly review of 14 to 20 December with 0 workouts and 45 minutes of cardio. Sample account." src="after-review.jpg"> |

## Checked for the same mistake

- **Training's numbers** were right: its heading, the week card and the week rows already count these sessions. Only the message above was wrong.
- **Training blocks** show workouts, not cardio sessions, so nothing is missing there.
- **The review's cardio minutes** come from the server and were right. Only the offer was missing.

## How it was checked

- **The reviewer's failing test passes,** and so do new tests for the count, for loading, failed and really zero, for the weekly review and for Training's message. For each part of the change I took it out and saw a test fail.
- **In the running app,** with a cardio-only sample account: Home, Training, reload, offline reload, a session logged offline and then sent, a workout with a lift and a run beside it, deleting it, Undo, and deleting it for good. The numbers were right at each step.
- **Late and failing answers:** I held back or broke the server's figures and the workouts, one at a time.
- An account with both kinds shows the same numbers as before at 360, 390 and 440 px.
- **With all open pull requests merged together:** no conflict, and 1,140 related web tests and the typecheck pass. On this branch 888 related web tests pass, and all 1,321 native tests passed before the last web-only changes.
- **An independent review** found no wrong number. It found Training's message, three parts without a test and a missing native note. All are fixed.

No release note of its own: "Same numbers everywhere", which #733 adds, already says that cardio matches between Home and Training.

**To try it:** this needs an account with cardio from an old version. With any account: delete the only workout of this week and look at Home while Undo is showing.

## Risks

- No saved data changes, and no badge, border or streak depends on this count.
- These old sessions still don't colour their day in the week or the calendar, as before: a day there opens its workouts, and they have none. "Training days" beside the calendar also counts days with a workout only, the same as on profiles, while the weekly streak counts cardio too.
- On the first opening after the update without signal, the saved figures are still from the old version and don't list these sessions. The count is right once the server answers.

## Android and iOS

_Suggestion, not tested on Android/iOS._ The app shares the rule for the count but doesn't pass the old sessions yet, so its numbers stay as they are. Only one thing changes there: before the server has answered, Cardio sessions shows "–" instead of 0. What the app still does differently is listed in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

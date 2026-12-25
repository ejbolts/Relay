# A split counts the sessions of a day so that Up next never goes back

E6. Branch `feature/split-counts-day-in-order`, folder /home/user/wt/split-day-order. Made from E1 (#746, d46f9617) with #739 (a48be051) merged in. Text: "Merge #728, #739 and #746 first".

## Fault, shown on relay-base (develop 6b2d36a1, fault.py on 8412)
| Split that follows workouts | After Upper at 07:00 | After a run from the cardio form, same day |
| --- | --- | --- |
| Upper, Cardio, Lower | Cardio | **Cardio** (should be Lower) |
| Cardio, Upper, Lower | Lower | Lower (right) |

## The rule
Sessions without a start time count first in their day, as before. One exception: if that brings the split round to a day that the same sessions do in either order, and counting them last is the shorter way through the split, they count last.
- **Why right for a member:** the place of such a session is unknown. Of two possible orders, the one that does the same work and passes over fewer days is the likelier. Up next stops naming a day done that same day.
- **Why it can't go back:** Up next only changes when the old answer is a day the sessions also do in the other order. The new place is after that day.
- **Why not E1's order (`workout_order`):** it keeps an untimed session where it was saved. A run entered after Upper then comes second, and Cardio, Upper, Lower goes back to Upper. So the split has its own rule, one function on each side.
- **Why not "the place that brings the split furthest":** tried. For Upper, Cardio, Upper, Lower with Cardio timed and Upper not, it skips the second Upper day.
- **Also tried:** counting last whenever Up next would name a day done that day: 1 case in 125,000 changes went back, and two-day splits (Upper, Cardio) stayed wrong.

## It starts on 4 January 2027
A split is replayed from its whole history on each read. Without a date, a member who followed the wrong Up next last week could see the split jump over a day not done. On the sample accounts with made-up runs added, 36 of 102 usual splits would stand elsewhere today. With the date: none.
**For the lead:** if the release goes out after 4 January, move the date: `UNTIMED_CAN_COUNT_LAST_FROM` in backend/app/training_split.py and frontend/src/trainingSplit.ts, the cases dated 2027-01-03/04, the release line and the technical reference.

## Changed
- Server: `_replay` and `_do_day` in training_split.py; `logged_split_workouts` also says whether a session has a start time.
- App: `replay` and `doDay` in trainingSplit.ts; upNextDone.ts passes `timed`.
- splitFollowCases.json: 20 cases kept (one renamed), 11 added. With the old rule four of them fail in the app and five on the server.
- Release line after E1's own, technical reference.

## Proof (scripts in /tmp/relay-review/split-day-order/)
- fuzz.py, the real old and new server code: 100,000 single days from any place in random splits (rest days, mixed days, types outside the split, up to 5 sessions). 97,447 the same, 2,553 further on, 0 back, none passes over more days. Checked with a second implementation of its own (sim.py).
- The same script, histories with skips: 997,744 days before the date, next day and missed days identical.
- app.mjs: the app's `followSplit` = the server in 93,759 of 93,759 histories; `upNextDone` (Home without signal, with skips) = the server in 40,000 of 40,000.
- accounts.py: all 17 sample accounts, their own 3 splits and six usual ones, day by day: no difference, also with runs added on half the lifting days.
- In the app at 390 with the phone's clock on 4 January (walk.mjs): after the run Up next is Lower; without signal "Done today, Cardio day", then Lower once sent; on 3 January still Cardio; on develop Cardio. 360 and 440 too. No console errors.

## Checks
Head 34594a5c. No `-q`, exit code after each:
- Server: 94 passed in the split, routines, dashboard and order tests, exit 0 (run before #739's last commit, which changes no server file).
- Web: 2,087 of 2,087 related, exit 0. Jest: 153 in 12 suites, exit 0. Mobile typecheck, tsc, eslint, Prettier, ruff, build: 0.
- Merge check: clean against every open branch. Two old ones (lock-body-sex, trash-icon) conflict with #739 as well. Merged with #724: 81 server and 97 web tests pass.

## For a reviewer
- Over several days the two rules can stand apart until the member's next sessions bring them together (0.8% of the days after the date in the random histories, where nearly half the sessions have no start time). That only happens after the date, when the member follows the new Up next.
- The date is written in two places; the cases for 3 and 4 January fail if they differ.
- Not checked: a real phone, the native app's screens.

## After the review: state (updated after each point)
- Points 1-5 and 8 pushed (9a6667c7). Reviewer's numbers reached exactly; app = server 93,759 histories (with and without the first day) and 40,000 offline; four processes at once keep one day; split read 6.7 ms parent, 13.5 before (34594a5c), 10.3 now. Next: tsc/build/mobile, conflict check, walk, texts.

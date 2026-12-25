Planned as [D4 in the review's change list](https://github.com/ejbolts/Relay/blob/7c92a9b74fa07966e0d4ba73692128fc7f8193fd/docs/reviews/2026-12-24-app-review/CHANGES.md#d4-a-workout-stays-editable-after-merging-exercises). It can be merged in any order.

## What changed and why

If you merged two exercises that you had done in the same workout, that workout then held the exercise twice. **It could never be saved again:** "An exercise can only be added once per workout." A workout that was still open during the merge couldn't be finished either. Both faults are in the live app.

- **The two become one:** all sets in their order, with the notes, machines and machine settings of both.
- **Where one entry can't hold everything, both stay and the workout still saves.** That is so with two seat settings, sets with and without a machine, two supersets, very long notes or more than 100 sets.
- **Cardio always stays two sessions.** Climb, longest run, pace and zones count per session, so joining two would take borders away or give badges nobody earned.
- **Each cardio session keeps its own numbers.** Before, one without calories took over those of its twin at the next update, so 300 kcal counted as 600. This also holds when you correct, move, add or delete a session.
- **Nothing in your history changes by itself.** A workout that already has the fault can be edited again, and is joined when you save it.

## Before and after

An edit of a workout after its two pulldown exercises were merged (390 x 844):

| Before | After |
| --- | --- |
| <img width="250" alt="Before: the save is refused, because an exercise can only be added once per workout" src="https://raw.githubusercontent.com/ejbolts/Relay/68dec134a113e6edb1771360315e19db35990ccd/app-review-2026-12-24/merge-editable/workout-saved-before-390x844.jpg"> | <img width="250" alt="After: saved, with all six sets and both notes under Lat Pulldown" src="https://raw.githubusercontent.com/ejbolts/Relay/68dec134a113e6edb1771360315e19db35990ccd/app-review-2026-12-24/merge-editable/workout-saved-after-390x844.jpg"> |

| A merged hill walk and easy walk |
| --- |
| <img width="250" alt="Both walks stay sessions of their own. Only the first one's distance was edited, from 6 to 7 km" src="https://raw.githubusercontent.com/ejbolts/Relay/68dec134a113e6edb1771360315e19db35990ccd/app-review-2026-12-24/merge-editable/workout-saved-cardio-after-390x844.jpg"> |

The layout did not change, so there are no pictures at other sizes.

## How it was checked

- **Generated histories:** 36 workouts with strength, machines, notes, settings, supersets and cardio, merged, then all edited, then a new release started. Sets, records, borders, badges, muscle volume and training time are the same after every step, also when three workouts were still open during the merge.
- **An independent reviewer looked twice.** The first version also repaired old workouts at start. They showed that this could keep a server from starting and take an earned Everest border away (9,400 to 7,240 m), so it was dropped and cardio is no longer joined. They also found that long notes were still refused, that settings and supersets got lost, and, in the second look, that a set done without a machine was given one. All are fixed with tests.
- On the final version they ran 135 generated workouts through merges, edits, finishing and a new release, 66 of them with one exercise three times or more. No set, note or machine changed. The order of the sets changed in 3 (see Risks).
- Old workouts opened and saved in the browser without errors. Finishing a workout was tested on the server, not in the browser.
- Together with #683 and #711 it merges without conflicts, and their tests pass. That check showed that a merge on another device at the moment you finish could be refused; it is now saved right.
- 30 new server tests in the first version, the related ones, types and lint. One older test changed on purpose: the server no longer refuses a strength exercise sent twice, it joins the two.

### Found by a later outside review

If you corrected one of two merged runs to the same time and distance as the other, the two swapped their calories. The server told the runs apart by their length, and only after the save. It now compares the save with the stored workout first. Entries that did not change are found first, then those with the same note, the same sets, and last the same place. The same goes for the fields an older app does not know, such as partial reps: they used to stay at a place in the list, and now go along with the exercise.

It was checked with the reviewer's test, which first failed with 300 and 200 kcal swapped, and 57 new ones: correcting the first, the second or both, deleting, moving, adding, three runs, several sets, an older app, the same save sent twice, and a merge on another device just before the save. They also pass together with #683, #711 and #727. The new look-up adds about 2.5 ms to a save of 20 exercises.

**To try it:** log a workout with an exercise of your own and Lat Pulldown. Merge yours into Lat Pulldown, then edit and save the workout.

## Risks

- **Medium:** a merge now rewrites the workouts that had both exercises. No set, note, setting or photo is dropped, but a merge can't be undone, as before.
- If you merge two exercises of one workout into a third, one after the other, their sets can end up in the order of the merges instead of the order you did them. The sets themselves stay the same.
- Two entries that one can't hold still show the exercise twice.
- A cardio session that an earlier update already gave its twin's numbers can't be told from a real one. **Edit metrics** on the session clears them.
- An app does not say which of two runs is which. If neither has a note, and you delete one and correct the other to be exactly like it in the same save, the server can't know which one is left. The numbers of the deleted run can then stay. Save in two steps to avoid it.
- Installed apps need no update: they open and save these workouts as they are.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ open a workout after such a merge, edit it and save. Finish a workout that had both exercises open during the merge. Edit one of two merged runs. The server does all of it, so the app should need no change.

Platforms: both

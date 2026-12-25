# Keep what you save on screen when the connection is slow

Pictures for [#754](https://github.com/ejbolts/Relay/pull/754), with its full text.

**Merge #722 and #727 first.** This branch contains both as they are now. #733 also takes a deleted workout off the calendar while its Undo shows; both together count each deletion once. Web only. Planned as [E2 in the review's change list](https://github.com/ejbolts/Relay/blob/e20e4ea4bb0ecf5956260235d7b2578c7134d871/docs/reviews/2026-12-24-app-review/CHANGES.md#e2-after-a-save-never-the-old-numbers).

## What changed and why

On a slow connection, Relay shows what is saved on the phone when the server hasn't answered after 4 seconds. That also happened straight after a save. So a change was there for a moment, and then the old number came back for up to 30 seconds. It looked as if the save was lost.

- **What you save goes into the saved copy too:** as soon as the server confirms a change, the phone puts it into its own copies. A slow or missing connection then shows the change, not what was there before it. This covers workouts, cardio sessions, exercises, weight goals, body measurements, split names and days in the list of splits, workout types and training settings.
- **No screen waits longer for it:** when the server stops answering, screens open from the saved copy as fast as before.
- **A deleted workout stays away:** out of the lists, off the calendar and out of the workout count, from the moment the deletion is sent until the server has answered. If the server refuses it, or its answer is lost, the workout comes back at once.
- **Also after closing the app:** closing Relay while Undo still shows sends the deletion, as before. When you open it again, the workout no longer reappears.
- **Merged or renamed exercises:** the new name shows at once in the exercise list and in your workouts.
- **Edited or deleted cardio sessions:** they show at once, and the form no longer waits until everything has been read again.
- **An answer that comes late never wins:** when two reads cross on a slow line, the one asked for last is kept. An answer that was asked for before a save gets the save put into it. Two quick saves of the same thing end with the second, whichever answer comes first.

**What still follows later:** figures only the server works out, such as records, the charts of an exercise and this week's sets and volume. On a slow line they show the value from before the save until the server has answered, as they do now. The same goes for the day Home names after Skip or a split change, and for the next 7 days on the Splits page.

## Before and after

Eight seconds after changing the end time from 18:14 to 19:45, on a line where every answer takes 10 seconds:

| Before | After |
| --- | --- |
| <img width="250" alt="Before at 390 pixels: the notice says Workout saved, but the day still shows Legs A with 59 minutes" src="before-saved-390x844.jpg"> | <img width="250" alt="After at 390 pixels: the day shows Legs A with 2 hours 30 minutes" src="after-saved-390x844.jpg"> |

<details><summary>At 360 and 440 pixels</summary>

A later edit of the same workout, by 5 minutes more each time.

| | Before | After |
| --- | --- | --- |
| 360 | <img width="250" alt="Before at 360 pixels: still 2 hours 30 minutes" src="before-saved-360x780.jpg"> | <img width="250" alt="After at 360 pixels: 2 hours 35 minutes" src="after-saved-360x780.jpg"> |
| 440 | <img width="250" alt="Before at 440 pixels: still 2 hours 35 minutes" src="before-saved-440x956.jpg"> | <img width="250" alt="After at 440 pixels: 2 hours 40 minutes" src="after-saved-440x956.jpg"> |

</details>

## How it was checked

In the running app with the sample accounts. Every read took 10 seconds, or only the list of workouts did:

| After this | Before | Now |
| --- | --- | --- |
| A workout's length changed | The old length came back after 4 seconds and stayed up to 25 seconds more | The new length at once, and it stays |
| A workout deleted | Still in the list for 29 seconds, on the calendar for 34 | Gone at once, and it stays away |
| A cardio session changed while the page was still loading (8 seconds an answer) | The old minutes stayed for the 26 seconds watched | The new minutes at once, and they stay |
| Two exercises merged | The old exercise showed for up to 27 seconds | Gone at once from the list and your workouts |
| A new weight goal (3 seconds an answer) | The new goal, then the old one again for 3 seconds | The new goal, and it stays |
| A workout finished | Dropped out of this week again for 21 seconds | Counted, and it stays (from #727) |
| Bodyweight logged | Right at once | The same |

When the server stops answering straight after a save, compared with #722 and #727 alone:

| Screen | Without this change | With it |
| --- | --- | --- |
| An exercise's page | 4.6 seconds | 4.7 seconds |
| Training split | 0.2 seconds | 0.2 seconds |
| Home, opened again | 0.3 seconds | 0.3 seconds |
| Finishing a live workout after opening the app again | 4.8 seconds | 4.9 seconds |

| Special case | Result |
| --- | --- |
| Undo while the list is still slow | The workout is back at once and stays, also after opening the app again |
| The server refuses the deletion | It comes back, with a notice |
| The answer to the deletion is lost | It comes back, with a notice. The server's truth follows after about 75 seconds, as before |
| Closed right after a delete | It stays away on opening, on a slow line and without a connection |
| Two saves shortly after each other | Both show and stay |
| Another device deletes something in between | Your change stays; theirs shows with the server's answer, after about 36 seconds in the run |
| No connection | The saved copy opens at once, with the change in it |

- **The browser's own Back button:** right after a save, it leaves the app, as before. On return the new length shows at once; before, it was the old one for more than 6 seconds. While a save is on its way, Back works as before. With Undo showing, it leaves the app and the deletion is sent, as before; on return the workout is gone, where it used to show again for more than 12 seconds. (Checked on an earlier state of this branch.)
- **On a normal connection:** the same number of requests as with #722 and #727 alone: 13 after an edit, 14 after a delete. (Also checked on the earlier state.)
- **Tests:** 298 web tests in 20 files on the final state, 520 in 26 files before its last small fixes, plus the typecheck, eslint, Prettier and the build. The new ones cover what each kind of save changes, reads and saves that cross, an answer asked for before a save, a clock that jumps, refused and lost deletions, Undo, and opening the app again. The tests for the saved copies were seen to fail with each part of the change taken out.
- **Every kind of save against the server:** 59 different saves were made and the phone's changed copy compared with the server's next answer. What differed: the order of some lists, fields the app doesn't show, and figures or colours that were behind before this change too.
- **Skip on a slow line:** tapped again while Home still named the old day, it moves the split by one day, not two, as before.
- **Start of the app:** 2.6 KB more to load before Home (1.2%). About 0.6 KB of that also comes with #733.
- **Merging:** no conflict with any open pull request. On an earlier state, merged with eight branches that touch the same files, the typecheck and 187 tests pass.

**To try it:** in the browser's developer tools, set the network to a slow profile. Change the end time of a workout and save it, then open its day on the calendar. The new length is there and stays. Delete a workout and close the app while Undo shows; on opening it again, the workout is gone.

## Risks

- After a change to a workout, records, exercise charts and this week's sets, volume and muscles follow with the server's answer. On a slow line the "Updating" sign can be gone before that.
- Changes that rewrite a lot at once are not put into the saved copies: importing or undoing an import, restoring a backup, deleting the sample data, and photos of machines.
- While Undo shows, the calendar still has the deleted workout. #733 changes that.
- If the deletion never reaches the server because the app was closed, the workout stays hidden until the server answers within 4 seconds, and then comes back.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app has its own saved copies and doesn't do this yet. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

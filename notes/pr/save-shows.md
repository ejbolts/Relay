**Merge #722 and #727 first.** This branch contains both as they are now. #733 also takes a deleted workout off the calendar while its Undo shows; both together count each deletion once. Web only. Planned as {{plan:E2|E2 in the review's change list}}.

## What changed and why

On a slow connection, Relay shows what is saved on the phone when the server hasn't answered after 4 seconds. That also happened straight after a save. So a change was there for a moment, and then the old number came back for up to 30 seconds. It looked as if the save was lost.

- **What you save goes into the saved copy too:** as soon as the server confirms a change, the phone puts it into its own copies. A slow or missing connection then shows the change, not what was there before it. This covers workouts, cardio sessions, exercises, the split and its Skip, weight goals, body measurements, routines, workout types and settings.
- **No screen waits longer for it:** when the server stops answering, screens open from the saved copy as fast as before.
- **A deleted workout stays away:** out of the lists, off the calendar and out of the workout count, from the moment the deletion is sent until the server has answered. If the server refuses it, or its answer is lost, the workout comes back at once.
- **Also after closing the app:** closing Relay while Undo still shows sends the deletion, as before. When you open it again, the workout no longer reappears.
- **Merged or renamed exercises:** the new name shows at once in the exercise list and in your workouts.
- **Edited or deleted cardio sessions:** they show at once, and the form no longer waits until everything has been read again.
- **An answer that comes late never wins:** when two reads cross on a slow line, the one asked for last is kept. An answer that was asked for before a save gets the save put into it.

**What still follows later:** figures only the server works out, such as records, the charts of an exercise and this week's sets and volume. On a slow line they show the value from before the save until the server has answered, as they do now.

## Before and after

Eight seconds after changing the end time from 18:14 to 19:45, on a line where every answer takes 10 seconds:

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/save-shows/before-saved-390x844.png|Before at 390 pixels: the notice says Workout saved, but the day still shows Legs A with 59 minutes}} | {{img:/tmp/relay-review/media/save-shows/after-saved-390x844.png|After at 390 pixels: the day shows Legs A with 2 hours 30 minutes}} |

<details><summary>At 360 and 440 pixels</summary>

A later edit of the same workout, by 5 minutes more each time.

| | Before | After |
| --- | --- | --- |
| 360 | {{img:/tmp/relay-review/media/save-shows/before-saved-360x780.png|Before at 360 pixels: still 2 hours 30 minutes}} | {{img:/tmp/relay-review/media/save-shows/after-saved-360x780.png|After at 360 pixels: 2 hours 35 minutes}} |
| 440 | {{img:/tmp/relay-review/media/save-shows/before-saved-440x956.png|Before at 440 pixels: still 2 hours 35 minutes}} | {{img:/tmp/relay-review/media/save-shows/after-saved-440x956.png|After at 440 pixels: 2 hours 40 minutes}} |

</details>

## How it was checked

In the running app with the sample accounts. Every read took 10 seconds, or only the list of workouts did:

| After this | Before | Now |
| --- | --- | --- |
| A workout's length changed | The old length came back after 4 seconds and stayed up to 25 seconds more | The new length at once, and it stays |
| A workout deleted | Still in the list for 29 seconds, on the calendar for 34 | Gone at once, and it stays away |
| Two exercises merged | The old exercise showed for up to 27 seconds | Gone at once everywhere |
| A workout finished | Dropped out of this week again for 21 seconds | Counted at once, and it stays (from #727) |
| Bodyweight logged | Right at once | The same |

| Special case | Result |
| --- | --- |
| Undo while the list is still slow | The workout is back at once and stays, also after opening the app again |
| The server refuses the deletion | It comes back, with a notice |
| The answer to the deletion is lost | It comes back, with a notice. The server's truth follows after about 75 seconds, as before |
| Closed right after a delete | It stays away on opening, on a slow line and without a connection |
| Two saves shortly after each other | Both show and stay |
| Another device deletes something in between | Your change stays; theirs shows with the server's answer |
| The server accepts questions but never answers | Every screen opens within half a second from the saved copy |
| No connection | The saved copy opens at once, with the deletion in it |
| An older server | Edits and deletes show and stay |

- **The browser's own Back button:** right after a save, it leaves the app, as before. On return the new length shows at once; before, it was the old one for more than 6 seconds. While a save is on its way, Back works as before. With Undo showing, it leaves the app and the deletion is sent, as before; on return the workout is gone, where it used to show again for more than 12 seconds.
- **On a normal connection:** the same number of requests and the same bytes as with #722 and #727 alone: 13 requests after an edit, 14 after a delete.
- **New tests:** 246 related web tests in 17 files, the typecheck, eslint, Prettier and the build. The new ones cover the rule, reads that cross, clocks that jump, refused and lost deletions, Undo, and opening the app again.
- **Start of the app:** 2.2 KB more to load before Home (1%). About 0.6 KB of that also comes with #733.
- **Merging:** no conflict with any of the 71 open pull requests. Merged with four branches that touch the same screens, the typecheck and 163 tests pass.

**To try it:** in the browser's developer tools, set the network to a slow profile. Change the end time of a workout and save it, then open its day on the calendar. The new length is there and stays. Delete a workout and close the app while Undo shows; on opening it again, the workout is gone.

## Risks

- After an edit, the sets, volume and muscles of this week on Home still follow with the server's answer. The loading sign shows until then.
- While Undo shows, the calendar still has the deleted workout. #733 changes that.
- If the app is closed without a connection while Undo shows, the deletion is never sent. The workout stays hidden until the server answers, and then comes back.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the two rules are in shared files without browser code (`savedCopyAge.ts` and `savedExercise.ts`). The native app has its own saved copies and doesn't use them yet. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzb9pEeMXiruaH5hW1y

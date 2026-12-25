**Merge #707 first.** This branch contains its commits. No migration, no server change.

## What changed and why

You import a CSV that brings a new exercise, lose signal in the gym and log sets with that exercise. Meanwhile you undo the import on your laptop. Back online, the phone shows **Workout recovery** with one button, Retry loading exercises. It never helps: the sets are on the phone, but you can't open, finish or discard the workout. If you had already finished it, Home says "Exercise 03bf69a0-… was not found." and Review workout ends on the same screen.

The server can't prevent this. It keeps the exercises of a live workout it knows (#707), but this one was never sent.

- **The workout opens again by itself.** The phone now remembers what each exercise is (name, kind, muscles, equipment). When the server no longer has it, the app takes your exercise of the same name, or makes it again. Sets, notes, order, supersets and rest times stay as they were.
- **A finished workout is sent too,** in the same way, without a message.
- **Never made twice.** The server refuses a second exercise of the same name, so two tabs, a lost answer or a reload halfway end with one.
- **If that can't work,** for example for a workout started before this update, Workout recovery shows the sets with **Choose an exercise** (the usual list) and **Discard workout** (the usual question).
- **Without signal** it says that the workout is safe on this device, and Relay looks again by itself, also on a line that carries nothing while the phone counts as online.
- **Only in your own account:** when someone else signs in meanwhile, nothing of the first account is made in theirs.

Merging exercises was never a problem: the old exercise leads to the one it was merged into. Besides undoing an import, only restoring a backup can take one away.

## Before and after

| Back online: before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/live-after-undo/back-before-390x844.png|Before at 390 pixels: Workout recovery with only the button Retry loading exercises}} | {{img:/tmp/relay-review/media/live-after-undo/back-after-390x844.png|After at 390 pixels: the workout is open again with Hammer Chest Press and its ticked set}} |

| Finished before the undo reached the phone: before | After: sent, nothing to do |
| --- | --- |
| {{img:/tmp/relay-review/media/live-after-undo/finish-before-390x844.png|Before at 390 pixels: a card on Home says that the exercise with a long id was not found}} | {{img:/tmp/relay-review/media/live-after-undo/finish-after-390x844.png|After at 390 pixels: Home without that card}} |

| After: a workout from before this update | After: no connection |
| --- | --- |
| {{img:/tmp/relay-review/media/live-after-undo/old-after-390x844.png|After at 390 pixels: Exercise 1 of 2 with its set, Choose an exercise, Try again and Discard workout}} | {{img:/tmp/relay-review/media/live-after-undo/nosignal-after-390x844.png|After at 390 pixels: the workout is safe on this device, with the same buttons}} |

<details><summary>After at 360 and 440 pixels</summary>

| | Opened again | Workout from before this update | No connection |
| --- | --- | --- | --- |
| 360 | {{img:/tmp/relay-review/media/live-after-undo/back-after-360x780.png|Opened again at 360 pixels}} | {{img:/tmp/relay-review/media/live-after-undo/old-after-360x780.png|Workout recovery at 360 pixels}} | {{img:/tmp/relay-review/media/live-after-undo/nosignal-after-360x780.png|No connection at 360 pixels}} |
| 440 | {{img:/tmp/relay-review/media/live-after-undo/back-after-440x956.png|Opened again at 440 pixels}} | {{img:/tmp/relay-review/media/live-after-undo/old-after-440x956.png|Workout recovery at 440 pixels}} | {{img:/tmp/relay-review/media/live-after-undo/nosignal-after-440x956.png|No connection at 440 pixels}} |

</details>

## How it was checked

- **In the running app at 390 pixels, with taps:** import, signal off, start a workout with the new exercise in a superset, tick sets, undo the import from another session, signal on. Before: stuck. After: open again, every set and note identical, one exercise of that name, and the workout could be finished and arrived on the server.
- **Also there:** two tabs at once (one exercise), a workout finished without signal (arrives with all its sets), no connection (the read of the exercises blocked), and a workout from before this update (another exercise chosen, sets identical; discarded after the question). No console errors except the server's refusals and the requests without signal.
- **The server's live workout** takes the new field as it is. An app from before this update leaves it out, without a conflict, and the next new one adds it again.
- **Lost connection:** with the server out of reach but the phone still online, the workout opened by itself 12 seconds after the server was back. A finished workout whose exercises couldn't be read then waits and is sent later.
- **Another account:** with two exercises missing and another account signing in on a second tab in between, none was made in that account.
- **Tests:** 24 new ones, one of them for the server. The ones that run the whole app fail without the change, and each later fix has one that fails without it. The closest 542 web tests passed before the last fixes and the closest 249 on the final state, with the typecheck, lint and the build.

**To try it:** import a CSV with one new exercise. On the phone turn on flight mode, start an empty workout, add that exercise and tick a set. Undo the import on a computer, then turn flight mode off.

## Risks

- **An exercise you removed with the undo comes back** if a workout on a phone uses it. Otherwise its sets would have nowhere to go.
- **Photos of a machine** of the exercise that is gone are dropped from the workout, as when you swap an exercise.
- A workout started before this update gets the names as soon as the new version has it open while the exercise still exists. Only one that is already stuck needs you to choose.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app has the same dead end and isn't changed here. The rule is in a shared file without browser parts (`frontend/src/missingExercises.ts`), so the app needs to store the extra field and show the same choices.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

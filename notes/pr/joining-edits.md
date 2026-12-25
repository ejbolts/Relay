**Merge #713 first**, and what it needs before it (#682, #686, #696). This branch contains their commits, so until then their changes show up here too. Planned as {{plan:D20|D20 in the review's change list}}.

## What changed and why

Somebody corrects an earlier workout, presses Save and joins a friend's Train together session while that save is on its way. Joining closed the editor. If the save then failed, or asked a question, the typed corrections were gone without a word. The stored workout itself was safe.

Now joining goes through at once, but the session waits until the corrections are safe.

- **While they are being saved,** the editor stays and a message says "Training with Sam once your edit is saved." The session then opens by itself.
- **If the save fails or asks something,** the editor stays, or comes back if you had left it, with every number. The message says "Save or discard your changes to train with Sam."
- **While it waits,** the same words stay beside **Save**, after the message has gone.
- **Undo your changes and go back,** and the session opens too.
- **A name or note you are typing in its popup** counts as well: the popup stays, and the session opens once you have saved the workout or thrown the text away.
- **Without changes in an editor** joining is as before.

Three things in the same place are better too:

- **When the save worked,** the app stepped back out of the live workout it had just opened. Now it stays there.
- **A link opened over corrections you had not saved yet** asked "Discard changes?", and you joined only once the editor was closed. Now you join at once, and the session waits in the same way.
- **Logging for a partner:** you change 8 reps to 9, the answer gets lost, and you correct it back to 8. Their workout kept the 9 and nothing said so. Now the first change is sent again before the correction, so the 8 arrives.

## Before and after

**Joining while the corrections are being saved**

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/joining-edits/join-saving-before-360x780.png|Before at 360 pixels: the editor is gone, the live workout is open}} | {{img:/tmp/relay-review/media/joining-edits/join-saving-after-360x780.png|After at 360 pixels: the editor stays, and a message says when the session opens}} |
| {{img:/tmp/relay-review/media/joining-edits/join-saving-before-390x844.png|Before at 390 pixels}} | {{img:/tmp/relay-review/media/joining-edits/join-saving-after-390x844.png|After at 390 pixels}} |
| {{img:/tmp/relay-review/media/joining-edits/join-saving-before-440x956.png|Before at 440 pixels}} | {{img:/tmp/relay-review/media/joining-edits/join-saving-after-440x956.png|After at 440 pixels}} |

**The save then fails**

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/joining-edits/join-failed-before-390x844.png|Before: nothing says that the save failed, and the 77.5 kg is gone}} | {{img:/tmp/relay-review/media/joining-edits/join-failed-after-390x844.png|After: the 77.5 kg is still there, with the error}} |

**The line that stays beside Save, after the message has gone:**

{{img:/tmp/relay-review/media/joining-edits/join-note-after-390x844.png|After at 390 pixels: above Save workout it says to save or discard the changes to train with Hayden Heavy}}

## How it was checked

- **An independent review** recommends merging. It found one wait that never ended (changes undone, then Back) and two smaller gaps: only a passing message explained the wait, and the same link opened again said "This code has expired". All three are fixed, each with a test.

- **A fourth review round** found that a name being typed was lost when the join was answered. It was repeated in the running app before and after the fix, for the name and an exercise's note. The same holds for every other popup over the editor, such as the exercise picker. Six new tests cover this; five fail without the fix.
- **In the running app with two accounts**, asking the server each time what is stored:

| The save | What happened |
| --- | --- |
| slow, then works | saved, then the session opens |
| fails, or its answer is lost | every number stays; Save again, and the session opens |
| changed on another device meanwhile | the question comes; "Keep my version" and "Load latest" both lead on to the session |
| would take a border away | the question comes; "Keep editing" keeps the numbers |

- **Also tried there:** leaving the editor before or after the save fails, a code scanned while typing, a slow join, an expired code, a session your friend ends meanwhile, offline, no workout running, leaving the session, and opening the app again in the middle of a save.
- **Joining without changes** opens the session at once, with no extra request. Not timed closely: the machine was busy.
- **Thirteen earlier new tests.** Eleven fail without the fix. The other two guard cases that already worked. The related tests pass (97 web, 167 native).
- The messages and the line beside Save fit on two lines at every width from 320 to 440 pixels, with a name of 12 letters. Nothing scrolls sideways.
- What loads before Home grows by 0.2 KB.

**To try it:** start a workout. Open an earlier one under **Training**, tap **Edit**, change a weight. Turn on a slow connection in the browser's tools, tap **Save** and open a friend's Train together link in the same tab.

## Risks

- `App.tsx` decides when the session opens. An editor tells it whether it holds unsaved changes (`unsavedEdit`).
- With a very slow save the session waits as long as the save does. Your friend already sees you in it.
- Closing the app while the save is on its way still loses corrections that never arrived, as before and as without joining.
- No server change and no migration.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ from its code, the native app opens the live workout above the edit screen, so the corrections stay there. That difference is in `mobile/PARITY.md`. The partner fix is in a shared module (`frontend/src/trainTogether.ts`) and reaches both apps.

Platforms: web for joining (difference recorded in mobile/PARITY.md), both for a partner's correction

# Review of A9 · Unsaved changes

## Recheck of `acc5b0b0`, 24 Dec: merge
The must-fix and the points I asked for are fixed, and I found nothing new broken around them. New build only, port 8377.

- **Sharing after a lost answer:** private to public, public to private, and friends only to and from public. While the choices are read again there is no badge and no line. Then badge, line and server agree in all four, and the save counts as done.
- **Reading fails too,** both directions: only "Cannot reach the server" and "Try again", also after leaving the page and coming back. Once the server answers, the badge is right.
- **Also right:** a change that never reached the server, a refusal (500), leaving the page while saving, and a share switch whose answer was lost.
- **Forward, Keep, Back, Discard** ends on Home, with no added entry. Forward then Discard opens Settings, and Back from there returns to the split. Forward on the question, twice 40 ms apart, or followed at once by Back: nothing lost. Forward without a change still just goes.
- **Past workout:** Forward asks and Keep keeps it (the entry ahead was made by my script). Forward then Discard closes it to Training, as the builder said.
- **Around it:** spaces after the split's name do not ask, a typed workout type does, and Back still asks and keeps.

One effect to know: when both save and read fail, for example offline, the whole sharing card gives way to the error and "Try again". That is honest, and needs no change.

I read the new tests and did not run them, nor repeat the merge with #685. Scripts and logs: `review-unsaved/recheck/`.

---

## First review (head `ee7be958`, ports 8345 new, 8346 base, then the merge with #685): merge after fixes
Arrow, All splits, Escape, Back and Forward never lost a change to the split without asking. But one new sentence can be untrue about privacy, and Forward leaves the history in the wrong order.

## Must fix
1. **The sharing line can say "private" while the profile is public.** Private, confirm Public, the server stores it but the reply is lost, then pick Friends only. Screen: "Not changed yet. Your profile is still private." Server: `public`. The other direction is wrong too, and the badge stays wrong after leaving the page and coming back. The badge is older code; the sentence is new.
   Evidence: `sharing-says-private-is-public-390x844.png`, `a5.mjs`. Code: `ProfileSharing.tsx`, the `catch` in `save()` and `sharing-unchanged`.
   Fix: after a failed save, read the choices again, and hide the line until that works. Add a test. After a plain refusal (500) everything is right.

## Should fix
2. **Forward, Keep, Back, Discard lands on the wrong screen.** With Settings ahead in the history, Forward asks; Keep, then Back, asks again; Discard opens Settings instead of Home. The next Back opens the split editor again. History grew from 4 to 5 entries. Nothing is lost. Evidence: `a3b.mjs`. Code: `restoreNavigation` in `App.tsx`: pushing an entry is right after Back, but after Forward it should step back.
3. **A space at the end of the split's name asks**, although the server trims it (`trim_routine_name`), so saving would change nothing. Fix: trim the name in `savedContent` (`splitEditing.ts`), with a test.
4. **The known gaps are incomplete.** Being signed out elsewhere also drops the split: the sign-in page says "Your workout is saved." and nothing about the split (`fail-d1-signed-out-8345.png`). From the code, a tapped phone notification loads the app anew (`push-notifications.js:27`). Name both in the pull request beside reloading.

## Optional
5. A name typed under "New workout type" but not added is dropped without a question (`a1.mjs`).
6. A friend's split just saved from their profile: Back asks, but Forward changes the screen under the open editor. The changes stay (`g1.mjs`).
7. From the code, not seen: `WorkoutNameDialog` takes `openedWith` when it mounts. Mounted again, typed text would count as unchanged.
8. After X or a tap beside the note, Keep editing returns focus to X or the dialog, not the field.
9. At 200 % text on 320 and 360, X covers "changes?" and "Keep editing" spills out of its button (`c2-regular-360x780-200.png`). The shared popup's layout is not changed here; base not measured.

## Tested and fine
- **Split, 390:** no question after 10 changes that were undone (sets, name, in use, date, day order, types, rep range, rest day), nor without a change. Arrow and All splits also at 440.
- **Back:** on the question, and twice 30 ms apart: nothing lost, no added entries. The browser's own Back key in a real window, five times without a tap, never left the app.
- **Saving:** offline and refused saves keep the change, and Back then asks. Back while saving does nothing. Another device renaming the split causes no question.
- **Note over a workout with the rest timer,** 390, and 360 with reduced motion: untouched, only spaces, and typed then deleted never ask. After Discard the next Back goes Home.
- **844x390 and 360x400:** both buttons whole and visible.
- **Merged with #685 (`90c84dd8`), 360:** clean merge, builds. With a menu open, one Back closes it, two fast ones ask, three close the question again. Discard goes Home and saves nothing. The note run matches the branch alone.
- **Rules:** pure shared logic, release bullet and `PARITY.md` are there. I read the main tests and did not run them; they press the real ways out.

On base too: Back on an unchanged editor leaves Home in the history twice.

Not tested: a waiting start, signing out by hand, a real phone or on-screen keyboard. The workout name got one short run.

## Pictures for the pull request (`media/unsaved/`, `-before-` and `-after-390x844.png`)
1. `split-leave-with-changes`
2. `settings-sharing-choice-waits`
3. `logger-exercise-note-back`

Leave out the others. Retake none, unless the sharing line changes its words.

Evidence is in `/tmp/relay-review/review-unsaved/`.

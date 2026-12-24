# A9 · Unsaved changes are never dropped without a word

Branch `feature/keep-unsaved-split`, folder `/home/user/wt/unsaved`, head `acc5b0b0`, on develop `6b2d36a1`, pushed. No pull request opened. Merged into A18.

## What changed
1. **Split editor.** Arrow, "All splits", Escape, phone Back, another tab and an opening workout ask "Discard changes?" when saving would change something: the days, the name, "in use" or the start date (`splitChanged` in `splitEditing.ts`). Without a change nothing is asked. The guide's own exit never asks.
2. **Exercise note in the workout (from A4's review).** Back, Escape, X and a tap beside the note ask while the text differs from the saved note, spaces around it aside. "Cancel" still closes at once: it is the button for dropping the text.
3. **Workout name (added 24 Dec, `ee7be958`).** "Name this workout" does the same as the note: Back, Escape, X and a tap beside it ask while the name differs from the one it opened with. "Cancel" closes at once.
4. **Profile sharing.** While a new choice waits, a line above the button says "Not changed yet. Your profile is still public." Leaving the page returns to the saved choice.
5. One question for all of them, also for past workouts: `DiscardChangesDialog.tsx` with `useDiscardChangesGuard` in `WorkoutEditGuard.tsx`.
6. Release bullet, technical reference and a `mobile/PARITY.md` bullet (the app has none of these). No other file in `mobile/` changed. The bullet now also says that the app still shows the earlier sharing choice after a lost answer.

## After the review (`acc5b0b0`)
| Point | Now |
| --- | --- |
| 1. The line could say "private" while the profile was public | After any failed save the choices are read again. While a new visibility is being saved, neither badge nor line is shown. If the server holds the new choice, it counts as saved. If the read fails too, only the error and "Try again" are shown |
| 2. Forward, Keep, Back, Discard | Ends on Home; no history entry is added. Forward, then Discard, goes on to where Forward led. From the code, not tried: for a past workout, Forward then Discard closes the editor as Back does |
| 3. Space after the split's name | Does not ask |
| 4. Known gaps | Named in the pull request text |
| 5. A typed but not added workout type | Asks |
| 8. Focus after X on the note | Not changed, see known gaps |

- **Tests:** 7 new cases and one longer one. 6 fail without the fixes. 196 related tests in 15 files pass; in `mobile/` the typecheck and 99 tests in 3 files. Types, lint, prettier and build are clean.
- **Browser, 360 dark, 390 and 440 light:** answer lost, answer and read both lost, refused, Try again, Forward then Discard, trailing space and typed type are all right. The reviewer's `a5.mjs` and `a3b.mjs` at 390: right on the new build, and the lost answer still shows "Private" for a public profile on the base.
- **Conflicts:** 31 branches, only the working notes.
- The results below are from the earlier commits. I did not repeat the speed runs, the wrap check or the A4 merge for these fixes.

## Results
**Base:** the split, the note and the unconfirmed choice behave as reported. The split and the note are dropped without a question on every way out (360, 390, 440).

| In the browser, new build | Seen at | Result |
| --- | --- | --- |
| Split: arrow, Escape, phone Back, All splits | 360, 390, 440, 1440 light; 390 dark; `sample-edge` 390 dark | Asked only after a change. Keep editing, and Back on the question, keep the change. Discard leaves and saves nothing |
| Note: phone Back, Escape, X, beside, Cancel, Save | the same sizes; `sample-edge` 390 light | The same. Save closes without a question |
| Workout name: the same ways out | 360, 390, 440 light; 390 dark | The same. The base dropped the name on every way out at the same three sizes |
| Sharing line | 360, 390, 440, 1440 | Right, also after confirming |
| A start that waits for Home while the split has changes | 390, both builds | Base drops the split and opens the workout. New build asks; Discard then opens the workout |
| 23 sizes, 320 to 690 wide, light and dark, two accounts | both questions, the note | 138 of 138 without wrapped buttons, clipping, sideways scroll or a target under 44 px |
| The same sizes and 1440, sharing line | longest sentence | One line; two even lines at 320 and 330 |

The last commit changes one CSS rule of the sharing line. After it I repeated the sharing runs, the split and note runs at 390 and the Settings wrap check; the other rows, the A4 merge and the speed figures are from the commit before (`8c07acb7`). The workout name came last (`ee7be958`): its browser runs are on that build, and 60 tests in the 5 related files pass. The other browser runs were not repeated for it.

The waiting start needed help in the test page: the date moved one day on, and the app's 4 s limit for slow reads stretched to 90 s.

**With A4 (`feature/back-closes-menus`, 90c84dd8), throw-away merge, 390 and 360:** with a menu or the exercise search open, the first Back closes only that, the second asks, and Back on the question keeps everything. Same for the workout's exercise menu and the note. 144 related tests pass on the merged code. Merge removed.

**Tests.** 253 in 24 files pass, 47 again after the last commit (CSS only). In `mobile/`: typecheck clean, 65 tests in the 2 files that use the shared modules. `tsc -b`, eslint on the changed files and the build are clean. Prettier is clean apart from `mobile/PARITY.md`, which fails on develop too.
One existing test changed: "makes templates available only after a saved day change" now answers the new question.

**Wrap check**, 6 widths, two accounts, base and new on the same day:
- Settings: 0 new on both. My first run showed 2 new, because my earlier scripts had finished guide steps on that copy, which adds "Set up" beside the name. On a fresh copy they are gone.
- Split: 6 "new" against the old baseline, 14 on the base today. All 6 elements are in the base's list.

**Console:** nothing new. `sample-edge` logs a 404 on both builds.

**Speed**, `sample-heavy`. The machine was busy (load 18 to 39).
| Bench, 6 single passes a side, median ms (range) | Base | New |
| --- | --- | --- |
| Tick a set, shown | 379 (320-499) | 343 (276-523) |
| Add a set, shown | 310 (229-405) | 382 (213-443) |
| Start the workout, shown | 637 (520-1261) | 620 (561-684) |

"Add a set" looked slower, so I measured main-thread CPU time and then swapped the ports. The slower side stayed with the port, not the build:
| Main thread, median ms | Run 1 base / new | Run 2, ports swapped, base / new |
| --- | --- | --- |
| Tick a set | 301 / 313 | 307 / 303 |
| Add a set | 394 / 419 | 417 / 391 |
| Start the workout | 473 / 501 | 487 / 501 |

## Pictures
`/tmp/relay-review/media/unsaved/`, all from 24 Dec. For the pull request, as the reviewer chose, `-before-390x844.png` and `-after-390x844.png` of:
1. `split-leave-with-changes`
2. `settings-sharing-choice-waits`
3. `logger-exercise-note-back`

The fixes change nothing in these pictures, so none was retaken.

## What to attack
- Ways out I may have missed, such as a notification or friend link opened while the split has changes.
- Keep editing after a waiting start: that start is gone and must be tapped again.
- `splitChanged`: a change made and undone by hand should not ask.
- Two dialogs deep in the note: focus after Keep editing returns to the field after Back and Escape, not after X or a tap beside it.

## Known gaps
- Reloading or closing the app, being signed out elsewhere, or tapping a phone notification still loses a split or note that was not saved. The notification is from reading the code, not tried.
- A friend's split just saved from their profile: Back asks, but Forward changes the screen under the open editor (reviewer, on `ee7be958`). The changes stay.
- After X or a tap beside the note, Keep editing puts the focus on X or the dialog, not the field.
- At 200 % text on 320 and 360, the question's title and button run out of space (reviewer). It is the shared popup's layout.
- If a request that timed out reaches the server only after the choices were read again, the page can still be behind until it is opened anew.
- Browsers without `text-wrap: balance` put "only." alone on a second line at 320 and 330.
- No real phone was used.
- **A18** (`feature/split-editor-in-one-piece`) contains this branch. Both orders merge cleanly, as merge commits and as squashes. No branch conflicts, apart from the working notes, which conflict with every branch.

## Draft PR text
**Title:** Ask before unsaved changes are lost

### What changed and why
Leaving the split editor threw away every change without a word, whichever way you left. So did leaving an exercise's note or the workout's name. In Profile sharing, a new choice looked saved while it still waited for its button.

Leaving any of these now asks "Discard changes?", but only when there is something to lose. "Keep editing" returns to it as it was. "Cancel" in the note and the name still closes at once.

In Profile sharing, a line above the button says what still applies, such as "Not changed yet. Your profile is still public." Leaving the page returns to the saved choice. If a save fails, Relay reads the choices again before it says who can see your profile, because the change may have been stored although the answer never arrived.

The question is the one past workouts already had, now shared by them all.

### How it was verified and how to try it
Every way out was tried on the old and new build at three phone sizes, and on the new build in dark, on a desktop size and with an account full of long names. For Profile sharing the answer was cut off after the server had stored the change, in both directions, and the page then showed what the server held. Related web and mobile tests, types, lint and build pass. Ticking and adding a set took as long as before.

Try it: open Edit split, add a set and press Back. Choose Keep editing and the set is still there. Press Back again and choose Discard, and the split is as it was.

### Risks
A question that appears when nothing changed would be a nuisance, so the editor compares what would be saved with what was there. A workout that was waiting to start asks first if the split has changes.

Not covered: reloading or closing the app, being signed out from another device, and tapping a phone notification still lose unsaved changes.

### Android and iOS
Suggestion, not tested on Android/iOS: the app's split editor, exercise note, workout name and Profile sharing need a check for the same loss. After a save whose answer is lost, the app also still shows the earlier sharing choice. Both are recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

(Add the usual attribution lines when opening.)

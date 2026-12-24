# A3. A set row you can hit, and a heavier weight in one tap

Branch `feature/bigger-set-rows`, folder `/home/user/wt/set-rows`, on develop `6b2d36a1`, pushed. No pull request opened.

## What changed
1. **Every control of a set is a full target.** The row has no gaps: each control fills its column and the row's 48 px. The rest between two
   sets is 44 px high (was 30), so it no longer lies over the ticks. The drag handle stays and is 48 px high.
2. **Done sets look done.** Ticked rows have a 16% tint of their kind (green, warm-up orange, drop purple, attempted red). Rows still to do are plain.
3. **Nothing moves on a tick.** The bodyweight line stands under the last set and names its set ("Heaviest 82.5 kg · 0.99× BW").
   Its place is kept from the start, so "Add set" and the next exercises stay still too.
4. **An accidental second tap is ignored** for 500 ms on the set just ticked, by the taps' own times. Keys and screen readers are never held back.
5. **"− 2.5" and "+ 2.5" in the open set.** They replace the rest menu only where the line below shows the same rest; otherwise they get a line of
   their own above it. Decided once, as the set opens. The step is `nextWeightKg`, so 5 lb in pounds; just above zero the label shows the real,
   smaller step. Going back to the opening weight gives exactly that weight, not a rounded copy.
6. **More room for names.** The plate button moved to the column heads ("Plates"). "Back Squat" is on one line from 344 px (two at 320), "WEIGHT (KG)" from 320 px,
   and "Workout type" with its value in the "···" menu. The menu dots are thicker.
7. **Spoken names** use the number the row shows: the set after a warm-up is "set 1", the warm-up is "warm-up".

## Where I left your text, and why
- **Plain rows are see-through, not a solid card colour.** The solid colour showed as grey or white bands on the frosted card, clearest in Stained
  (`/tmp/relay-review/set-rows/sh-plain.png`). See-through draws nothing at all. While a row is swiped it is solid, so Delete never shows through.
- **"On machines with their own steps":** the app stores no step per machine, so there is nothing to show. Every machine uses 2.5 kg or 5 lb.

## Choices from pictures
- Shades: 9% was too faint on dark and OLED, 26% too heavy, dimmed text hides logged numbers. Picked 16% (`sh-light.png`, `sh-dark.png`).
- Step buttons: with the unit the text had to shrink to 13 px; a joined pair has no clear middle. Picked two separate buttons without the unit, which
  the column head already gives (`sh-steps.png`). All in `/tmp/relay-review/set-rows/`.

## Results (base and mine on the same day, sample accounts)
| | Base | Now |
| --- | --- | --- |
| Controls under 44 px in one exercise, 320 to 440 px in steps of 10, 690, 1440 | 33 of 39, 34 of 42 with a set open | **0** at every width |
| Double taps (80 to 480 ms) that left the set done | 0 of 5 | **5 of 5** |
| Second tap after 700 ms unticks | yes | yes |
| Ticks that moved a row, "Add set" or another exercise | 9 of 9 | **0 of 9** |
| "Same as last time plus 2.5 kg", 5 exercises x 3 sets | 20 taps + 15 typed characters | **25 taps + 0 characters** |
| wrap-check, logger and cardio-logger, 2 accounts | | **0 new, 68 fixed** |
A workout with every kind of set (302 controls: superset, drop, attempted, warm-ups, 12 sets, notes, extra reps, cardio) has 2 under 44 px: see gaps.

wrap-check also lists 9 "at more widths": the record badge under the weight (344 to 390, was 360 to 390) and two muscle names in the weekly sets shelf.

**Speed** (sample-heavy). The machine was never quiet (load 20 to 50), so there are two measures.

Bench, 8 single passes a side taking turns, timing lane, 4x CPU, medians in ms (range). Fixed work 676 / 680, so both sides had the same machine:
| | Base | Now |
| --- | --- | --- |
| Tick a set, until it answers | 332 (296-376) | 362 (296-464) |
| Tick a set, until it shows done | 313 (276-354) | 328 (287-482) |
| Add a set, until it answers | 276 (224-312) | 260 (240-496) |
| Add a set, until it shows | 314 (258-332) | 282 (252-618) |
| Start the workout, until it shows | 646 (545-923) | 706 (543-801) |

CPU time, which other work on the machine does not count towards; three runs, 17 rounds a side, medians per run in ms:
| | Base | Now |
| --- | --- | --- |
| Main thread, tick a set | 153, 155, 178 | 146, 166, 173 |
| Main thread, add a set | 155, 148, 219 | 149, 160, 194 |
| Main thread, start the workout | 289, 255, 288 | 262, 294, 322 |
| Whole browser, tick a set (two runs) | 515, 605 | 590, 630 |
| Whole browser, add a set (two runs) | 470, 605 | 555, 680 |

Reading: the main thread does the same work. The whole browser used 4 to 18% more in both runs for a tick and an added set, probably for drawing the taller
card; the ranges overlap. The bench shows no clear difference: a tick is 15 to 30 ms slower, adding a set 16 to 32 ms faster. So "not slower" is
likely but **not proven**; measure once more on a quiet machine before the merge. The plain `b-browser/bench.mjs` compares different sets here (see "stacked"), so
use `/tmp/relay-review/set-rows/bench-rows.mjs` and `cpu.mjs`.

## Commands
- `npx tsc -b`, `npx eslint` and `npx prettier --check` on the changed files: exit 0. `vite build`: fine.
- Vitest, 15 files (logger controls, recovery, extra reps, exercise swap, the new modules): 308 of 309 pass. The one left, AppExerciseSwap "asks every
  time, from every type to every other", has its own 30 s limit. Alone, taking turns: base and mine each failed 2 of 3, at 30 s. So it is not this change, but CI must confirm.
- `mobile/`: `npm run typecheck` 0. Jest, 6 files: 84 of 86 pass; two loggerTools tests ran out of their 30 s and 60 s limits. Alone, one passes; the other ("changing type asks every time") also runs out on base. No `mobile/` source changed.
- No console errors on sample-regular. One early run on sample-edge showed a single 404; I did not check whether base has it too.
- Not run locally: full suites (CI's job).

## Looked at
Light, dark, OLED, Stained light and dark; 320, 360, 390, 440, 690, 1440, landscape 844x390 and 740x360; 200% text; reduced motion; kg and lb; a
94-character name; swiping, dragging by the corner of the handle, arrow keys on the handle, swipe-delete and undo.
Evidence: `/tmp/relay-review/media/set-rows/` (36 pictures and `workout-logger-three-sets-one-thumb-after-360x780.gif`, 0.5 MB; stalls of the busy test
machine over 0.6 s are shortened). Scripts and logs: `/tmp/relay-review/set-rows/`.

## Known gaps
- **A set with a record badge:** weight (25 px high) and badge (31 px) share the 48 px row. Both at 44 px would make the row grow on a tick.
- **Cards are longer:** each rest line takes 14 px more. A four-set exercise is about 70 px taller at 390 px.
- At 320 px "101.25 kg" and "100" reps almost touch. "Romanian Deadlift" is still on two lines at 360 px.
- 200% text: better than before (nothing leaves the card), but long weights still meet the reps and "Plates" covers "REPS".
- The phone keyboard was only imitated with a shorter window. No real phone was used.
- A second tap that lands on another control, after a tick scrolls to the superset partner, is not caught.

## For the branches stacked on this one (A15, B10, C7, C8)
- Sizes come from `--set-row`, `--rest-row`, `--set-values` and `--set-cols` in `pulse.css`; cardio overrides `--set-values`. They are px on purpose.
- `SetEditorTools` mounts with each open set and decides its layout once. B10: a remembered card must not keep it mounted across sets; `names` and
  `heaviestLine` depend on all sets of the exercise, so memoise on `movement.sets`, `bodyweight` and the unit.
- Use `names[index]` for every label. A logged set's tick is still "Complete set 1", with `aria-pressed="true"`; "Mark set 1 incomplete" is gone.
  Scripts that look for "Complete set" skip warm-ups now ("Complete warm-up"); `b-browser/bench.mjs` does, so I used a copy that goes by class.
- `checkSet` needs the tap's time (`event.timeStamp`, or null for a key).
- `.heaviest-set-line` is the last child of `.set-grid`, and is there, empty, before the first tick. The plate button is in the head.
- A new stylesheet must be listed in `appStyles.ts`, or the build stops.
- merge-check: the only conflict is with `feature/app-review-working-notes` (tree). feature/back-closes-menus has a test that looks for "Set 1 type", which still works.

## Pull request text (draft)
**Title:** Bigger set rows, one-tap weight steps and no accidental untick

**What changed and why**
Logging a set is the most used action, and most of its controls were smaller than a thumb. Every control in a set row is now at least 44 px both ways.
Ticking no longer moves the rows below, and a second tap within half a second no longer unticks the set. − 2.5 and + 2.5 (5 lb in pounds) in the open
set change the weight without typing. They replace the rest menu only when the line below already shows that rest. The plate button moved to the
column heads, so exercise names have more room. Ticked sets are tinted; sets still to do are plain.

**How it was verified and how to try it**
Measured at 320 to 440 px in steps of 10, 690 and 1440; double taps, moves on a tick and speed compared with develop (table above). Pictures and GIF below.
To try it: start a workout, tick a set twice quickly, tap the next weight, tap + 2.5, then the tick.

**Risks**
Cards are longer, because rest lines grew from 30 to 44 px. With a record badge, the weight and the badge share one row, so each is under 44 px high.
Spoken names of warm-ups, drop sets and ticks changed, which matters to scripts that look them up.

**Android and iOS**
The rules are in shared modules (`setTickGuard.ts`, `weightSteps.ts`, `setNames`, `heaviestSetLine`); the app does not use them yet, recorded in
`mobile/PARITY.md`. Suggestion, not tested on Android/iOS: guard the tick with the press event's own timestamp, and use 48 dp rows with a light haptic on the tick.

**Platforms:** web (mobile gap recorded in mobile/PARITY.md)

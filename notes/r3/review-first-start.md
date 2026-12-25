# D19 second look at b204efca (25 Dec): merge after small fixes (text only)

**Earlier points, against the code now**
- **F1 (late answer lands in the tapped field): fixed.** Seen in the app with the list 25 s late: empty weight stays empty, typing 70 gives 70; 50 filled in stays 50, typing gives 70; empty reps, typing 12 gives 12. The next exercise fills in meanwhile; the line follows when the field is left.
- **F2 (rows stay empty when React runs an update twice): fixed.** `started` is only added to, and a StrictMode test with a second rows update covers it.
- **F3 (reload before the answer): open, as agreed.** It is in the PR's risks.

**My own cases, in the app (sample-regular)**
- 72 x 5 typed before the answer: stays; the other exercises fill in.
- Plan cut to one exercise with 5 sets elsewhere, before the answer: the running workout keeps its five exercises and fills them all in.
- Same workout opened on a second device, set 1 ticked there as 77 x 5: kept on both devices and the server. The untouched exercise then kept its old rows on both, under the newer line.
- Start without a saved copy: the workout opened 25.5 s after the tap with the list 25 s late (one run). develop also waited for the whole answer (one run, list 20 s late, time not measured cleanly). Same screen on both: Home stays usable, "Getting your latest training…" at the top, "Empty" beside Start. `App.tsx` and `api.ts` equal develop. Acceptable, no reason to hold this PR.
- Tests: 13 of 13 (rule and hook), 31 of 31 (`AppOpeningData`), at a 120 s limit.

**Rare risk, shown with the server's `merge` function only, not seen in the app:** if a second device ticks 50 x 9 just before the first one fills in 61, the merge gives 61 x 9 ticked, without a question. It needs one workout on two devices in the seconds between a slow start and the answer. Name it in the risks.

**Text fixes**
1. `frontend/release.json` and `docs/RELEASE-NOTES.md`: "the sets you haven't touched fill in as soon as it arrives" is not true: one typed value keeps the whole exercise, and the rows follow some seconds later. Use "the exercises you haven't touched fill in soon after it arrives".
2. PR: replace "It did not re-check the fix." with "It then re-checked the fixed version in the running app: a tapped weight or reps field keeps its value until you type."
3. PR, Risks: add "If the same workout is also open on a second device, untouched rows can stay as they were, and a set ticked there just before the rows fill in can take the newer weight."

The PR's other claims agree with the code and my runs (22 new tests counted). The six pictures match their captions. Not tested: real phones, tapping "Empty" during the wait.

---

# Review of D19: the first start on a new device is filled in

`feature/first-start-filled` at 01651041, on top of #684. Port 8429 ran D19; 8430 ran #684 alone, and for a while D19 with #700 and #703. App code not changed.

## Verdict: **merge after fixes** (one must-fix: F1)

The fault is real and the fix works: on every sample account the first start ends equal to the second. But the late answer can corrupt a number being entered.

## Findings

**F1, must-fix. The late answer lands in the field you are about to type in.** Start with the list held back, tap set 1's weight, wait for the answer, type.

| Field | Before | After the answer | Typed | Result |
| --- | --- | --- | --- | --- |
| Weight, `sample-new` | empty | 61 | 70 | **6170** |
| Weight, `sample-regular` | 50, selected | 61, caret at the end | 70 | **6170** |
| Reps, `sample-new` | empty | 9 | 12 | **912** |

- On #684 alone the empty weight takes 70 correctly, so D19 introduces this.
- Cause: opening a field changes no row, so `refillStart` (`startRefill.ts`) sees the exercise as untouched. The field takes the new value and loses its selection (`WeightInput.tsx`; reps at `WorkoutLoggerScreen.tsx:3491`).
- Fix, either way: select the new value when it replaces the one in the focused field, or hold that exercise's refill until the field is left. Test weight and reps, from an empty and a filled row.
- Picture: `/tmp/relay-review/review-d19/pics/D19new-focus-typed.png`.

**F2, should-fix. `refillStart` changes `started` inside a state updater** (`WorkoutLoggerScreen.tsx:1082`). React may run an updater twice; the second run then finds rows that differ from the remembered ones and leaves them empty. Shown in a small test component under StrictMode with another rows update in the same pass. Not seen in the built app. Fix: return the new memory instead of changing it.

**F3, optional. A reload before the answer keeps the old rows** under the new line. Reproduced; stated in the PR.

## Checked and found fine

- **First against second start**, list held 15 s, workout logged elsewhere yesterday: rows, whole draft and target lines equal for regular, heavy, edge (pounds), new and admin (plan with a cardio exercise). New and admin had no plan, so I gave them one.
- **Without the change** (#684, regular): rows stay 50 × 9, 80 × 5 … under "stay at 61 kg".
- **Unit level, first equals second:** kilograms, pounds, warm-ups with a drop set, assisted, bodyweight, planned weights, cardio, never logged.
- **A typed weight stays** while the other exercises fill in.
- **Answer lost for 20 s, offline then online, logger minimised:** all fill in afterwards.
- **Two quick taps on Start:** one workout.
- **Workout finished elsewhere today:** right rows, but the answer came before the start, so no late refill.
- **Merged locally with #700 and #703:** no conflicts; Repeat with a late answer fills in too.
- **Tests:** 29 of 29 related pass. Merged, 47 of 47 in three app test files with a 120 s limit; at the normal 5 s many timed out at load 45 to 50.
- Docs, release bullet and `PARITY.md` match the behaviour.

## Waiting and speed

- With the list held, the logger mostly opened 3 to 6 s after the tap. In some runs Start waited for the whole held answer (up to 37 s), showing "Getting your latest training…". D19 does not touch that code (`App.tsx`, `api.ts`).
- Start with the list held, by turns in the timing lane, median (range): 1.5 s (0.9–3.6, n = 7) before, 1.4 s (0.9–4.6, n = 7) with D19. The ranges overlap.
- Ordinary opening, `sample-heavy`, by turns in the timing lane, n = 7, median (range) in ms: Home 617 (318–2242) before, 453 (354–1546) with D19; Start 782 (632–2477) before, 794 (600–4547) with D19. No difference shown.
- A refill costs about 1 ms with 2,000 workouts.

## Not tested

Deload weeks, an exercise swapped or removed in the plan elsewhere, saved machines, one live workout on two devices, 360 and 440 px, dark mode, real phones.

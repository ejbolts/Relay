# Review of D25 `feature/loose-ends-together` at 11d3bcc7 (reviewer, 25 Dec)
Before = HEAD with the 9 own commits reverted (`/home/user/wt/rle-before`, dc4fab39); after = 11d3bcc7 (`/home/user/wt/rle-after`).
Pictures/logs: /tmp/relay-review/review-loose-ends/
## Status: working (started 08:55)
- Point 1 ok on Profile/Collection (after). "48 / 50 workouts and cardio" in Collection breaks at 360 as "…workouts and / cardio" (one word alone), 320-350 "…workouts / and cardio"; from 370 one line. "Log 5 workouts, cardio included" (unlocked) takes 2 lines 320-412.
- Point 1 words: cardio logged on its own before #727 (source_workout_id null) does NOT count, only cardio-only workouts: sample-regular "48 / 50 workouts and cardio" while Training has 24 sessions.
- Point 7: 600 typed over suggested 122.5 is asked in browser (after). Text names "the reference set at 122.5 kg", no such set on screen (it is the overwritten suggestion).
- Point 7 hole (code, workoutMovements.ts:179 + setEntryConfirmation.ts referenceSetWeight): resumed/edited workouts mark every unticked set fromPrevious, so a typed 600 there counts as "Relay's suggestion" and is no longer asked. To prove in browser.
- Point 2 proven in browser: before Undo gone after minimising, after Undo over Home puts the exercise back; then focus is on BODY (risk is stated in the PR; the button that minimising focuses, "Resume active workout", is there to use).
- Point 3 proven (after): offline tick, other device finishes, "Keep this device" -> rest pill 1:02 goes on. startedAt never changes in the logger ("Correct workout time" edits a duration), and Resume of a finished workout gets a new start time, so no false match.
- Point 7 before/after proven: suggested 122.5 before a 25 kg set: before asks "Is 122.5 kg intended?", after ticks. 600 is asked in both.
- Point 5 title fine at 320-440 (2 balanced lines <390, 3 at 200 %).
- Wording for the reward line, compared in the app at 320/360: "48 / 50 with cardio" = one line from 320 up in Collection AND on Profile beside "26 collected" (15 px instead of 30 px at 320/344); "48 / 50 workouts + cardio" = one line only from 360. "998 / 1,000 workouts and cardio" takes 3 lines in the Collection at 320 and 2 at 360.
- Training header "48 workouts · 24 cardio logged" vs reward "48 / 50 workouts and cardio" (sample-regular, 21 standalone + 3 cardio-only): the words read as the sum (72) but only cardio-only WORKOUTS count.
- Weekly progress API (/api/profile/collection/progress 21-27 Dec): regular 42 -> 48, unit "workouts" => "+6 workouts", while Training/weekly review count 3 workouts that week (weeklyReview.ts:128 strength only). Contradiction of point 1 stays there; not named in the PR text. Popup itself not opened by me.
- Tests: after: 180/182 (two emoji-sheet timeouts, load), AppWorkoutRecovery 188/188 with 90 s timeout (first run: cascade after one timeout). Before (red): say-how-many-sets, warm-up title x2, rest kept, py cardio test fail as they should.
- savedWorkouts.test.tsx: "Resume reopens a saved workout, and Finish saves over it" fails at line 270 on this branch AND on plain develop 6b2d36a1 (own worktree rle-dev), the other 7 (6) pass. Also with 25 s instead of 5 s for "Workout complete": so not just slowness. Workout is finished ("No workout in progress"), only the summary is missing. Branch has no mobile source change.
- Point 4 before/after proven in browser ("12 reps at 0 kg" / "0 kg × 12" -> "12 reps").
- Point 6 proven: "2 sets logged · Save also ticks 2 sets you filled in" -> saved 4 ticked. Fits 320-1440.
- Point 8 before/after proven.
- Point 9 proven: sample-new with workouts, /api/workouts held 3.5 s: before week card 263 -> 299 px, after 299 from the start (390); 302 -> 338 vs 338 (320).
- Finish pop-up (not reached by the builder): "Next: Regular 49 / 50 workouts and cardio" one line at 320-440, 2 lines at 200 %. Unlock pop-up "Log 50 workouts, cardio included" fine at 320-390.

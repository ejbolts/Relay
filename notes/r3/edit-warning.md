# C10. A warning before an edit costs you a reward

Branch `feature/warn-before-reward-loss`, folder `/home/user/wt/edit-warning`, **on top of #686 (C2, `feature/rewards-allow-rest`) and #696 (`feature/workout-list-reads-once`): merge those two first.**

## Status

- **Done:** the review's two must-fixes and the known gap (commit `e54f1087`, on top of a merge of #696). Pushed, servers off.
- **Left:** nothing here. Next: a second look at `e54f1087`, then #686, #696 and this one can be merged in that order.

## After the review
1. **The server's second look is from one moment** (`one_moment`, from #696), and the workout is loaded again before the second save. Two tests, both fail without the fix:
   a day's other workout logged again meanwhile (the edit was then **saved without asking**, 200), and the workout itself deleted meanwhile (500, now 404).
2. **"Keep editing" always brings you back to the editor** with your entries and focus on Save, also after Back or another tab while the server was looking. Two tests, both fail without the fix.
3. **More in an earlier session is asked about too.** The app asks the server when a set grew or was added **and the same exercise was done again on that day or later**. Records are
   kept per exercise, so this is a little narrower than the review's "a later workout exists" and costs less. More in today's workout takes no check, unless a second one that day has the exercise.
   If the workout is older than what the phone has loaded, it asks. New server test for Old Rival.

## What changed
- **Server** (`tracker.py`, `border_impact.py`, `profile_badges.py`): `PUT /api/workouts/{id}?check_awards=true`. When the edit would take away a border or
  badge, nothing is saved and the answer is 409 `awards_at_stake` with the list. The check runs inside the save, after the records are worked out again.
- **App** (`useWorkoutConflictPrompt.tsx`, new pure module `editAwardLoss.ts`): asks the server to check only when something in the workout got smaller, went
  away or moved in time, or grew in an exercise done again since. Then it shows the picture list the delete warning uses. **Keep editing** leaves everything as it was.
- An award already lost before the edit is not blamed on it.

## Checked in the running app (sample-regular, real edits from tap to stored result)

| Edit | What happened |
| --- | --- |
| Squat 145 to 90 kg, base | Saved without a word: Squat Club IV and V and a Pound for Pound border gone, worn border taken off |
| The same, now | Asked, with all three borders. Keep editing: workout and awards identical. Save anyway: saved once, three borders gone |
| Run 21.5 to 12 km (pinned badge), now | Asked: First Half Marathon (pinned) and two 5K Pace borders. Back closes only the question |
| Changed on another device meanwhile | "Keep my version" first, then the question, then saved |
| Connection lost at Save anyway | Error in the editor, server unchanged; the next Save asks again |
| Set removed / date moved a week back, nothing at stake | Asked / checked and saved without a question |
| Note, workout type, heavier set today | Saved at once, the server is not asked to check |
| Back, or Back and Home, while the server looks | The question comes over that screen; Keep editing goes back to the editor: 90 kg still there, focus on Save, server unchanged. Save anyway then saves once |
| Earlier session raised above a later record | Asked: Old Rival. The same edit without a loss: checked, saved without a question |

- The last two rows, the badge and "heavier set today" were run on the final code, the others on `08e83caf`.
- Server tests only, not tried in the browser: removed exercise, future date, older app without the parameter, someone else's workout.
- Both answers for a border and a badge at 360x780, 390x844, 440x956 and dark at 390x844; on the base the same edits save without a word, same losses. The question fits at 23 sizes.
- Console: only the browser's own "409 (Conflict)" line for each question.

## Measured (sample-heavy, 1,652 workouts; cpu ms on the server, median of 3 rounds taking turns, timing lane)

| | develop | C2 | mine |
| --- | --- | --- | --- |
| Note / added set, nothing worn | 183 / 182 | 192 / 183 | 184 / 188 |
| **Lighter set, nothing worn (checked)** | 185 | 183 | **371** |
| Note / added set, border and badge worn | 506 / 520 | 382 / 370 | 412 / 389 |
| Lighter set, border and badge worn (checked) | 540 | 399 | 371 |

- **Notes, and more in today's workout, are not slower** beyond the spread between rounds. Load was 40 to 50 the whole time: compare columns, not absolute numbers.
- **A checked edit costs this account about 0.2 s more when nothing is worn or pinned** (the history is read just for the question). With something worn it was read already.

**New: adding a set to an older workout** is now checked when the exercise was done again since (median of 7, plain and checked in turns, lowest-highest):

| sample-heavy | plain | checked |
| --- | --- | --- |
| About a week / three years old, nothing worn | 167 (138-230) / 197 (167-364) | 343 (318-524) / 394 (334-621) |
| About a week old, border worn | 353 (309-548) | 450 (311-718) |

So it does show up in ordinary corrections of older workouts: **0.18 to 0.2 s of server work**, for an account this long. How often: on heavy, 0 of 5 exercises in the last day's
workout, 15 of 34 in the last week and 120 of 139 in the last 30 days were done again since; on regular 0 of 5, 0 of 15 and 48 of 67.

## Checks (final code)
- Server: 94 related tests pass (edit and delete warning, reads of one moment, revisions, auto-save, app versions).
- App: 79 related tests pass, 17 of them in `AppWorkoutConflict`. The four new tests for the must-fixes (two server, two app) fail without the fixes.
- `ruff`, `eslint` (0 errors, 2 old warnings), `prettier`, `tsc` and the build are fine. Full suites not run: that is for **Checks** on GitHub.

## Merging
- Clean with `develop` and the other open feature branches at `e54f1087`, except `popups-wait-for-home` in `UnlockSpotlight.tsx`, which conflicts with C2 alone too. Not looked at: `lock-body-sex`, `trash-icon-only-delete`, `workout-save-notes-button` (conflict with C2 alone).
- **`members-own-day` needs one line when the second of the two goes in:** `replace_workout` in `tracker.py` has `today = date.today()` in the check. It should use the day
  that branch uses in `border_impact` (`max(member_today(), min(workout.workout_date, latest_day()))`). Without it, an edit of a workout dated in a later day than
  the server's saves without the question. Tried together at `08e83caf`, without that line: 30 edit and delete warning tests passed.

## Known gaps
- In the very first session of an exercise, raising its first set above the others takes First PR away (shown on the server). Not asked: it would mean a check for today's workout too.
- Not asked either: the native app (in PARITY.md), resumed workouts (sent from the queue, nobody there), cardio logged on its own, weigh-ins, undoing an import, merging exercises.
- From the code, not tried: joining a Train together session with a workout running, while an edit is being saved, closes that edit; Keep editing then can't bring it back.

## Found on the way, not from this change
- **After saving an edit on a slow connection, the list can show the old numbers for 5 to 26 seconds** (base and mine). If the workout list takes over 4 seconds, the app
  shows this device's copy from before the save (`preferServer` in `api.ts`). The stored workout is right. Script: `/tmp/relay-review/edit-warning/slow-read.mjs`.

## Best picture pairs (`/tmp/relay-review/media/edit-warning/`)

1. `save-border-saved-before-360x780.png` (saved without a word) and `save-border-question-after-360x780.png`
2. `save-badge-saved-before-360x780.png` and `save-badge-question-after-390x844.png`
3. `save-border-kept-open-after-390x844.png` (Keep editing), new: `save-border-kept-open-after-leaving-390x844.png` (after Back)
4. New: `save-later-record-question-after-390x844.png`. Dark: `save-border-question-after-dark-390x844.png`. Smallest: `save-border-question-after-320x568.png`

## What a reviewer should attack
- `editCanCostAwards`: an edit that costs an award but returns false saves without a question.
- `doneSince` in `editAwardLoss.ts`: a later session this phone does not know about (logged on another device, list not refreshed) is not seen, so no question.
- The rollback in `replace_workout`: is really nothing left behind?

## PR text

> **What changed and why**
> Correcting a saved workout could quietly take away a border or badge. Deleting a workout already warned you, editing did not. Now Relay shows what you would lose and asks
> first. "Keep editing" changes nothing. "Save anyway" saves. Notes, added sets and other ordinary edits save as before.
> **Merge #686 and #696 first.**
>
> **How it was verified and how to try it**
> Tried in the running app with sample data, for borders and for a badge, with both answers, on three phone sizes, in light and dark.
> To try it: save a workout with a squat heavy enough for a new Squat Club border. Edit it, lower the weight and tap Save.
> Notes, and sets added to today's workout, are as fast as before. For a very long history, lowering something, or adding to an older workout, takes about 0.2 seconds more work on the server.
>
> **Risks**
> The question can be missed in one rare case: raising the first set in the very first session of an exercise can take First PR away. Older apps and the native app save without asking, as today.
>
> **Android and iOS** (Suggestion, not tested on Android/iOS)
> The rule for when to ask is in a shared file, so the native app can use it. It still needs its own question screen.
>
> Platforms: web (mobile gap recorded in mobile/PARITY.md)
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)
>
> https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

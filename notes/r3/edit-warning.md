# C10. A warning before an edit costs you a reward

Branch `feature/warn-before-reward-loss`, folder `/home/user/wt/edit-warning`, **stacked on C2 `feature/rewards-allow-rest`: C2 goes in first.**

## Status (paused for the usage limit)

- **Done:** everything in C10. Code, tests, pictures and PR text; branch pushed at `08e83caf`, nothing uncommitted. Servers 8359 and 8360 are stopped.
- **Left:** nothing in the branch itself. When `members-own-day` and this one are both in, add the one line under "Merging".
- **To go on:** a review can start from "What a reviewer should attack". Scripts are in `/tmp/relay-review/edit-warning/` (`flow.mjs`, `cases.mjs`, `sizes.mjs`).

## What changed

- **Server** (`tracker.py`, `border_impact.py`, `profile_badges.py`): `PUT /api/workouts/{id}?check_awards=true`. When the edit would take away a border or
  badge, nothing is saved and the answer is 409 `awards_at_stake` with the list. The check runs inside the save, after the records are worked out again.
- **App** (`useWorkoutConflictPrompt.tsx`, new pure module `editAwardLoss.ts`): asks the server to check only when something in the workout got smaller, went
  away or moved in time. Then it shows the picture list the delete warning uses: "Save these changes?", **Keep editing** or **Save anyway**.
- **Keep editing** leaves the editor open with your changes, focus back on Save. The stored workout and all awards stay exactly as they were.
- An award that was already lost before the edit is not blamed on it. A change from another device is asked about first, as now.

## Checked in the running app (sample-regular, real edits from tap to stored result)

| Edit | What happened |
| --- | --- |
| Squat 145 to 90 kg, base | Saved without a word: Squat Club IV and V and a Pound for Pound border gone, worn border taken off |
| The same, now | Asked, with all three borders. Keep editing: workout and awards identical. Save anyway: saved once, three borders gone |
| Run 21.5 to 12 km (pinned badge), now | Asked: First Half Marathon (pinned) and two 5K Pace borders. Back closes only the question |
| Set removed | Asked |
| Changed on another device meanwhile | "Keep my version" first, then the question, then saved |
| Connection lost at Save anyway | Error in the editor, server unchanged; the next Save asks again |
| Date moved a week back, nothing at stake | Checked, saved without a question |
| Note, workout type, heavier set | Saved at once, the server is not asked to check |

- Covered by server tests only, not tried in the browser: removed exercise, future date, older app without the parameter, someone else's workout.
- Border and badge, from edit to question to both answers, at 360x780, 390x844 and 440x956, plus dark at 390x844. The same edits on the base at the three sizes: saved without a word, same losses.
- The question fits at 23 sizes (320 to 690 wide, and 1440x900) with both buttons in view.
- Console: only the browser's own "409 (Conflict)" line for each question. No other errors.

## Measured (sample-heavy, 1,652 workouts; cpu ms on the server, median of 3 rounds taking turns, timing lane)

| | develop | C2 | mine |
| --- | --- | --- | --- |
| Note, nothing worn | 183 | 192 | 184 |
| Added set, nothing worn | 182 | 183 | 188 |
| **Lighter set, nothing worn (checked)** | 185 | 183 | **371** |
| Note, border and badge worn | 506 | 382 | 412 |
| Added set, border and badge worn | 520 | 370 | 389 |
| Lighter set, border and badge worn (checked) | 540 | 399 | 371 |

- **Ordinary edits are not slower** beyond the spread between rounds (note, worn: 355-399 for C2, 367-423 for mine).
- **A checked edit costs this account about 185 ms more when nothing is worn or pinned**, because the history is then read just for the question. With something worn
  it was read already. Load was 40 to 50 the whole time, so compare columns, not absolute numbers.

## Checks

- Server, final code: 81 tests passed (edit and delete warning, revisions, auto-save, badges). An earlier wider run, before the last move of code: 150 passed.
- App: 189 related tests, 188 passed. One in `ReleaseHistory` hit its 5-second limit on the busy machine and passed when run alone.
- `ruff`, `eslint` (0 errors; the 2 warnings are old), `prettier`, `tsc` and the build are fine. `prettier` also complains about `mobile/PARITY.md`, as it does in `develop`.
- The full suites were not run, as agreed: that is for **Checks** on GitHub.
- The timing was measured before the last move of server code, which changes no queries.

## Merging

- Clean with `develop` and every open feature branch, except `popups-wait-for-home` in `UnlockSpotlight.tsx`, which conflicts with C2 alone too. Not looked at again:
  `lock-body-sex`, `trash-icon-only-delete` and `workout-save-notes-button`, which already conflicted with C2 alone.
- **`members-own-day` needs one line when the second of the two goes in:** `replace_workout` in `tracker.py` has `today = date.today()` in the check. It should use the day
  that branch uses in `border_impact` (`max(member_today(), min(workout.workout_date, latest_day()))`). Without it, an edit of a workout dated in a later day than
  the server's saves without the question. The two together, without that line: 30 edit and delete warning tests pass.
- `mobile/`: only one line in `PARITY.md`, in "Differences by design". The place in ANCHORS conflicted with #701.

## Known gaps

- Making an early set heavier can take a *later* record away; that isn't asked about, because the app only asks when something gets smaller.
- Not asked either: resumed workouts (sent from the queue, nobody there), cardio logged on its own, weigh-ins, undoing an import, merging exercises.
- At 320 to 344 wide, "Pound for Pound II" breaks before "II", as in the delete warning today; #701 changes how those names are shown.
- The native app saves as today and doesn't ask yet (recorded in PARITY.md).

## Found on the way, not from this change

- **After saving an edit on a slow connection, the list can show the old numbers again.** When the workout list takes over 4 seconds, the app falls back to the copy
  saved on the device, which is from before the save. With the list held up for 7 seconds, base and mine both showed 90 kg, then 145 kg for 5 to 26 seconds, then
  90 kg. The stored workout is right all along. The cause is `preferServer` in `api.ts`, the same code in `develop`. Script: `/tmp/relay-review/edit-warning/slow-read.mjs`.

## Best picture pairs (`/tmp/relay-review/media/edit-warning/`)

1. `save-border-saved-before-390x844.png` (saved without a word) and `save-border-question-after-390x844.png`
2. `save-badge-saved-before-390x844.png` and `save-badge-question-after-390x844.png`
3. `save-border-question-after-390x844.png` and `save-border-kept-open-after-390x844.png` (Keep editing: everything still there)
4. Dark: `save-border-question-after-dark-390x844.png`. Smallest and widest: `save-border-question-after-320x568.png`, `...-1440x900.png`

## What a reviewer should attack

- `editCanCostAwards`: an edit that costs an award but returns false saves without a question.
- The rollback in `replace_workout`: is really nothing left behind (photos, video links, cardio sessions, live draft)?
- Two devices saving at the same moment as the question.

## PR text

> **What changed and why**
> Correcting a saved workout could quietly take away a border or badge. Deleting a workout already warned you, editing did not. Now Relay shows what you would lose and asks
> first. "Keep editing" changes nothing. "Save anyway" saves. Notes, added sets and other ordinary edits save as before.
> This goes in after the rest-days pull request (`feature/rewards-allow-rest`).
>
> **How it was verified and how to try it**
> Tried in the running app with sample data, for borders and for a badge, with both answers, on three phone sizes, in light and dark.
> To try it: save a workout with a squat heavy enough for a new Squat Club border. Edit it, lower the weight and tap Save.
> Ordinary edits are as fast as before. For a very long history, an edit that lowers something takes about 0.2 seconds more work on the server.
>
> **Risks**
> The question can be missed in one case: making an early set heavier can take a later record away. Older apps and the native app save without asking, as today.
>
> **Android and iOS** (Suggestion, not tested on Android/iOS)
> The rule for when to ask is in a shared file, so the native app can use it. It still needs its own question screen.
>
> Platforms: web (mobile gap recorded in mobile/PARITY.md)
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)
>
> https://claude.ai/code/session_01E9xbzckBUghFQX9mwxBQ5W

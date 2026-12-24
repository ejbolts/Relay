# A19: Signing out never drops a workout without a word

Branch `feature/sign-out-keeps-workout` (worktree `/home/user/wt/sign-out`), 2 commits on `c22f7dec` (PR #688), last `aa088f55`, pushed. No PR opened. **#688 must merge first.** Version stays 1.5.0.

## What changed
- **The fault, seen in the running app.** Remove an exercise, the answer is lost, Undo, Sign out: no question, the phone's copy is cleared, and after signing back in Back Squat and its two sets are gone.
- **The fix.** The check behind the existing question also counts a save of this workout that got no answer, until the server's copy has been read again. Because the check also decides what stays on the phone, the workout is now kept and sent after signing back in. The rule is `savedCopyInDoubt` in `frontend/src/unansweredDraftSaves.ts` (shared, no browser code).
- **Why "until the server's copy has been read":** a save that never arrived leaves its note behind until the next save. Without this, Relay would keep asking although everything is on the server. `activeWorkoutSync.ts` marks the note when it stores a server copy; the sync itself ignores the mark, so #688 works as before.
- **Comments waiting to send** now count too. They already stayed on the phone, but nothing said so.
- **The question and its words are unchanged.**

## What else is on the phone when somebody signs out
| Not on the server yet | Asks? | What happens to it |
| --- | --- | --- |
| Finished workout waiting | yes, as before | stays, sends after signing back in |
| Live workout with changes, cardio sets included | yes, as before | the same |
| Live workout put back after a lost answer | **now yes** | **was lost, now stays** |
| Body check-ins, reactions | yes, as before | stay and send |
| Comments waiting | **now yes** | stayed before too |
| A change to a partner's workout in Train together, still "Unsent change" | no | lost: it is only in memory |
| Photo or video upload under way | no | cut off |
| Cardio form, split edits, text typed but not sent | no | only on the open screen; cardio is A10, splits are A9 |
| Discarding a workout, not sent yet | no | the workout comes back from the server |

The last four rows are from reading the code, not from the app. They have no stored queue the check could count, except the discard, which loses no training.

## Other ways a session ends
| | Waiting work |
| --- | --- |
| Session expires, or signed out from another device | everything in the first five rows stays; the sign-in screen says "You were signed out. Your workout is saved." The lost-answer case is tested |
| Sign out everywhere | same check and question on this device; other devices as in the row above |
| Sign out from the "choose a new password" screen | no question, but the same things stay |
| **Another account signs in** | finished workouts, check-ins, reactions and comments wait unseen for their owner. **The live workout is discarded.** README says so, the question does not |
| Account deleted | all cleared, except waiting comments and the notes of unanswered saves, which stay in the browser's storage |

## Tests
| Command | Result |
| --- | --- |
| vitest, 21 changed and related files | 202 of 202 (60 s limit, for this busy machine only) |
| New tests on the code of #688 | 4 fail, as they should; the other new ones guard behaviour that was right already |
| `npx tsc -b`, eslint, prettier on changed files, `npm run build` | passed |
| mobile: typecheck; jest for workout sync and session | passed, 133 of 133 |

New file `signOutKeepsWorkout.test.tsx` runs the browser's real sync and sign-out against a stand-in server: lost answer, reload without connection, expired session, another account, deleted account, everything sent, sync after a lost answer, a save that never arrived, a discarded workout. The full suites were not run. No backend file changed.

## In the running app (`drive.mjs`, sample-regular)
Run at 360x780, 390x844 and 440x956, and dark at 390x844, all with the same result:

| Step | Result |
| --- | --- |
| Everything sent, Sign out | no question; the workout is there after signing back in |
| Lost answer, Undo, Sign out | asks; Cancel keeps everything |
| The same after a reload | asks |
| The same offline | asks; confirming shows "Cannot reach the server…", still signed in, workout there |
| Online, sign out, sign back in | exercise, both sets and superset on phone and server |
| Then Sign out again | no question |

A waiting comment as the only thing left (`comment.mjs`): asks, stays, sends once after signing in. Console errors were the cut connections and the 401 after signing out.

## For the lead to decide (not changed)
1. **Another account signing in discards a live workout** that the question just promised to send. Finished workouts are already set aside in that case; the live one could be too.
2. **Old fault, also in #688's build:** when the server's "session ended" message overtakes the answer to signing out, the app treats it as an ended session. With everything sent, the phone then keeps the workout and says "You were signed out. Your workout is saved." Nothing is lost. Seen in 1 of 6 traced runs and in some of the drives.
3. **Leftovers after deleting an account** (last row above).

## Known limits
- A save that the server handles only after its copy was read again is not noticed. It needs that delay, an Undo and a sign-out together.
- **Native app:** it does not have this gap. It asks whenever a live or finished workout is on the phone and never clears it. It does not mention waiting check-ins, reactions or comments, which stay too; one line in `mobile/PARITY.md`.

## What a reviewer should attack
- The mark on the note (`noteServerCopyRead`): can it be set when the server's copy was not read after the last save, for example with two tabs open?
- Signing out while a save is still on its way.

## Evidence
- Pictures: `/tmp/relay-review/media/sign-out/` (`sign-out-lost-answer-before-390x844.png`, `…-after-` at 360x780, 390x844, 440x956 and dark at 390x844). The question itself looks as before; "before" shows the sign-in screen that came at once.
- Scripts and logs: `/tmp/relay-review/sign-out/`.

---

# Draft PR text

**Title:** Ask before signing out when a workout may not be saved

**Merge #688 first.** This branch builds on its notes of unanswered saves.

## What changed and why
On a weak connection a save can reach the server while its answer is lost. After Undo, the phone's workout then looked the same as the last confirmed copy, so signing out said nothing and cleared the only right version. Relay now asks first, with the question it already had, and keeps the workout for the next sign-in. A comment still waiting to be sent counts too.

With everything sent, signing out asks nothing, as before.

## How it was verified and how to try it
Remove an exercise with logged sets while the answer to `/api/active-workout` is blocked, press Undo, then open Settings > Account & privacy > Sign out. Relay asks; sign out, sign back in, and the exercise is there. Also checked after a reload, offline, with everything sent, and with only a comment waiting. New tests cover these and an expired session, another account and a deleted account.

## Risks
- Relay may ask once more than needed after a failed save, until it has read the server's copy again.
- As before, a different account signing in on the same device discards a live workout.

## Android and iOS
Suggestion, not tested on Android/iOS: the app has no such gap, since it asks whenever a workout is on the phone. It could also mention waiting check-ins, reactions and comments.

Platforms: web (difference recorded in mobile/PARITY.md)

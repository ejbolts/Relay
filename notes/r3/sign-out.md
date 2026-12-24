# A19: Signing out never drops a workout without a word

Branch `feature/sign-out-keeps-workout` (worktree `/home/user/wt/sign-out`), PR #693, head `c5660342`, pushed. It contains #688's final head `c13d11c0`; **#688 must merge first.** Version stays 1.5.0. **Done:** everything, GitHub's Frontend, Backend and Mobile checks passed on this head. **Left:** nothing.

## What changed
- **The fault, seen in the running app.** Remove an exercise, the answer is lost, Undo, Sign out: no question, the phone's copy is cleared, and after signing back in Back Squat and its two sets are gone.
- **The fix.** The check behind the existing question also counts a save of this workout that got no answer, until the server's copy has been read again. Because the check also decides what stays on the phone, the workout is now kept and sent after signing back in. The rule is `savedCopyInDoubt` in `frontend/src/unansweredDraftSaves.ts` (shared, no browser code).
- **Why "until the server's copy has been read":** a save that never arrived leaves its note behind until the next save. Without this, Relay would keep asking although everything is on the server. `activeWorkoutSync.ts` marks the note when it stores a server copy; the sync itself ignores the mark, so #688 works as before.
- **Comments waiting to send** now count too. They already stayed on the phone, but nothing said so.
- **The question and its words are unchanged.**
- **Deleting the account clears everything Relay stored for it on this device** (decision 3; one exception outside Relay's reach, below). `clearAfterAccountDeletion` now also removes its waiting comments, the notes of its unanswered saves, the running rest, and every local-storage entry kept under its id: the last finished workout, tips, guides, seen notices, body figure, recent emojis and a few choices.
- **The false "You were signed out"** (decision 2) is fixed, see "The race" below.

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
| Account deleted here | everything of that account is cleared; other accounts' entries stay |
| Account deleted on another device | this phone only sees an ended session, so waiting work stays, as for an expired one |

## The race when a session ends
- **Cause:** the server closes the app's socket when the session ends. That can reach the page before the answer to the request that ended it. `useSessionConnection.ts:37` (`expired`) then makes `AuthGate.tsx:246` treat it as an ended session and keep the workout. When the answer does arrive, `request` in `api.ts` refused it as "The signed-in account changed.", so `signOutAndClear` stopped before clearing.
- **It hit deleting the account too, and worse:** the clean-up would not run, so the clearing above would sometimes have been skipped. That is why I fixed it although it is more than two lines: a small option in `api.ts`, used by three requests. Signing out, signing out everywhere and deleting now take their answer when nobody is signed in any more. If another account has signed in here meanwhile, the answer is still refused, so its data cannot be cleared.
- **Seen in the app after the fix:** in 1 of 3 traced sign-outs and in the one deletion, the socket came first; both ended clean.

## What stays after deleting the account
- **IndexedDB:** the whole saved copy goes (28 records before, 0 after). **Service worker cache:** only the app's own files, never account data. **Push:** already unsubscribed before (`releasePhonePushSubscription`), and the server deletes its row; not tried in the app, since the test browser has no subscription.
- **Device settings stay:** colours, plate bars, the device's random presence id, hidden merge suggestions (exercise ids only).
- **Cannot be cleared from the page:** photos in the browser's own HTTP cache. Profile, machine and workout photos are sent with `private, max-age=31536000, immutable` (`accounts.py:905`, `tracker.py:1715` and `1847`). A `Clear-Site-Data: "cache"` header on the delete answer could do it; that is a server change, not made here.

## Tests
| Command | Result |
| --- | --- |
| vitest, 31 changed and related files | 318 of 318 (60 s limit, for this busy machine only) |
| New tests on the code before each step | 4 fail for the question, 5 for deleting and the race, as they should; the others guard behaviour that was right already |
| `npx tsc -b`, eslint, prettier on changed files, `npm run build` | passed |
| mobile: typecheck; jest for session, workout sync and comments | passed, 117 of 117 on the last commit; 133 of 133 for the wider sync set on the one before |

New file `signOutKeepsWorkout.test.tsx` runs the browser's real sync and sign-out against a stand-in server: lost answer, reload without connection, expired session, another account, deleted account (also with the session seen to end first), everything sent, sync after a lost answer, a save that never arrived, a discarded workout. The full suites were not run. No backend file changed.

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

Deleting an account in the app (`delete.mjs`, on the private copy): nothing with its id is left in local storage, IndexedDB is empty, another account's waiting comment is still there, and the sign-in screen says "Your account was deleted."

The question's steps ran on the build before the last commit; signing out with everything sent (3 times) and deleting ran on the final build.

## For the owner (not changed)
**Another account signing in discards a live workout** that the question just promised to send. Finished workouts are already set aside in that case; the live one could be too.

## Known limits
- A save that the server handles only after its copy was read again is not noticed. It needs that delay, an Undo and a sign-out together.
- **Native app:** it does not have this gap. It asks whenever a live or finished workout is on the phone and never clears it. It does not mention waiting check-ins, reactions or comments, which stay too. After deleting an account it leaves waiting work and that account's entries on the phone (read in the code). Both are in one line in `mobile/PARITY.md`.

## What a reviewer should attack
- The mark on the note (`noteServerCopyRead`): can it be set when the server's copy was not read after the last save, for example with two tabs open?
- Signing out while a save is still on its way.
- `endsSession` in `api.ts`: the answer counts only while nobody is signed in.
- The sweep by account id in `forgetAccount`: it takes keys with the id between or after colons.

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

Deleting an account now removes everything Relay stored for it in the browser, including waiting comments and its last finished workout. Other accounts on the device keep theirs.

Signing out sometimes ended with "You were signed out. Your workout is saved." because the socket reported the end of the session before the answer arrived, and the clean-up was skipped. That is fixed for signing out and for deleting.

## How it was verified and how to try it
Remove an exercise with logged sets while the answer to `/api/active-workout` is blocked, press Undo, then open Settings > Account & privacy > Sign out. Relay asks; sign out, sign back in, and the exercise is there. Also checked after a reload, offline, with everything sent, and with only a comment waiting. New tests cover these, an expired session, another account, a deleted account, and the session ending before the answer arrives.

## Risks
- Signing out and deleting an account now accept their answer after the session is already known to have ended, but not once another account has signed in.
- Relay may ask once more than needed after a failed save, until it has read the server's copy again.
- As before, a different account signing in on the same device discards a live workout.

## Android and iOS
Suggestion, not tested on Android/iOS: the app has no such gap, since it asks whenever a workout is on the phone. It could also mention waiting check-ins, reactions and comments, and clear what is left on the phone after an account is deleted.

Platforms: web (difference recorded in mobile/PARITY.md)

## Outside review, round 2: fixed

**Found:** `693.patch`, "removes the deleted account's held check-ins even after a second sign-in" in `frontend/src/signOutKeepsWorkout.test.tsx`. Before: account a's held check-in was still there (`expected { at: ... } to be undefined`; 1 failed, 14 passed). Now it passes.

**Cause:** when another account signs in, the previous one's check-ins, reactions and finished workouts are set aside in a second store. A confirmed deletion cleared only the live queues. **Reactions and finished workouts had the same fault.**

**What changed:** `forgetAccount` in `frontend/src/sessionCleanup.ts` now also removes the deleted account's check-ins, reactions and finished workouts, live or set aside (`forgetAccountData` in `heldAccountData.ts`, `forgetFinishedWorkouts` in `finishedWorkoutQueue.ts`). Waiting comments were already covered. Only a deletion confirmed on this device does this.

**Tests:** all three kinds of work with one, two and three accounts on a device. After a deletion nothing of the deleted account is left in local storage and every other account gets all of its own back. After sessions that only expired, every account gets everything back. Without the fix, three of these tests fail.

**Also in this round:** #688's fix is merged in. A refused live save now stays noted until the choice is made, so signing out asks then too. The commit `86f7e8cb` from this morning (never clear another account's work) belongs to the earlier review round and is already described in the PR text.

| Check | Result |
| --- | --- |
| vitest, 31 related files, on `c5660342` | 350 of 350 |
| Generated sequences | part of the 350 above (200 per kind of server); the long runs are in the #688 report |
| Mobile: typecheck; jest `session/`, `workout/sync`, `omment` | passed; 117 of 117 on `c5660342` |
| GitHub: Frontend, Backend and Mobile checks on `c5660342` | all three passed (24 Dec) |
| `tsc -b`, eslint and prettier on changed files | passed before the last merge; GitHub's checks cover them on this head |

Not done: no browser run in this round. The shared helpers are available to the native app, but no `mobile/` source changed, so the app still leaves a deleted account's waiting work on the phone (already in `mobile/PARITY.md`).

**Still open:** if the answer to "Delete account" is lost, or the account is deleted from another device, what was stored here stays. Two open tabs: see the #688 report.

**Commits:** `c9cc8cc4` (merge of #688), `d777347a` (fix and tests), `aaa4493b` (merge of #688's shorter test), `c5660342` (merge of #688's final head, no conflict).

**Sentence for the PR text of #693:** replace "Whatever another account left on the phone stays." with: "This includes its check-ins, reactions and finished workouts that were set aside while another account used the phone. Whatever other accounts left on the phone stays, and a session that only expired still gets everything back."

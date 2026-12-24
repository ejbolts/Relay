# D17: finishing a workout keeps what another device logged in it

Branch `feature/finish-keeps-other-device` (worktree `/home/user/wt/finish-other-device`), stacked on #688 (`c13d11c0`), pushed. No PR opened. Version stays 1.5.0. No migration. No `mobile/` source file changed.

**Done:** everything, pushed at `059dbbd4`. **Left:** open the PR (GitHub's checks have not run on this branch; they start with the PR), an independent look, the usual follow-up to its result.

## The fault
Phone A starts a workout; the first save arrives but its answer is lost, and A stays offline. Phone B sees the workout and logs two sets. A finishes. A's finish could not name a revision, so the server took it, ended the live workout and **B's sets were gone, without a question**. The same happened when B had already finished that workout: A's version was dropped as "already saved".

## What changed
- **The finish says so.** When no save of the workout was ever answered, the app sends `active_workout_unanswered: true` (new, optional). If the server then still has a live copy, it refuses with the existing 409 `active_workout_changed` instead of ending it.
- **The phone looks before it asks.** It reads the server's copy (existing `finishAfterOwnLostSave`). Is it exactly one of its own saves, it finishes again with that revision and nobody is asked. Otherwise the workout waits for review, and opening it merges both phones' sets.
- **The next workout after a discard or finish that did not get through (gaps 2 and 3)** no longer brings up "Both devices changed" on one phone. The app now first reads the server. The discard is sent again by itself and has to be accepted before the next workout is sent, so a Train together partner hears of it; after a finish, the next workout waits until the finished one is saved. It asks only when another device changed the discarded workout or started its own.
- **One more silent loss closed on the way:** while a finished workout waited in the queue, #688's sync code could take the other phone's version as its own starting point; throwing the waiting workout away then ended the other phone's live workout, and reviewing it undid the other phone's changes. Now it asks, or merges. (Two new tests; both fail with #688's sync code.)
- **Older apps and servers:** an app that does not send the field is answered as before; an older server ignores it.

## Before and after
The reviewer's orders (every order of add, undo, discard, finish, nothing x answered, answer lost, not sent, offline):

| | #688 | D17 |
| --- | --- | --- |
| Two phones, 1,600 orders: lost without a question | 101 | **0** |
| Two phones: asks | 381 | 482 (the 101 now ask) |
| One phone, 32,000 orders: asks | 1,185 | **0** |
| One phone: lost, or came back | 0 | 0 |

Same result when the server announces the end late (another 32,000 and 1,600). His rejected idea for gap 2 is not used; the 2 orders it lost are fine here.

## Tests
| Command | Result |
| --- | --- |
| New `frontend/src/activeWorkoutOrders.test.ts`: every short order on one phone (nothing lost, nothing asked) and two phones (nothing lost), 3,200 orders | passes; 5 of its 8 cases fail with #688's sync code |
| New named tests in `activeWorkoutLostAnswer.test.ts` and `unansweredDraftSaves.test.ts` | pass; 7 fail with #688's sync code |
| Generated sequences, 12,000 per kind of server | 0 faults |
| The real sync code against the real API: 400 generated sequences (2,002 saves; 153 finishes taken, 119 refused) and 400 orders (927 saves) | 0 faults; one phone 200 of 200 without a question |
| The reviewer's other tests (discard, tabs, race, late answers) | pass; one phone's 1,728 discard orders now ask 0 times. Only the training partner's correction still fails: left out on purpose |
| pytest: unanswered saves, finished drafts, active workouts, save sessions, auto-save, client versions, Train together, workout revisions | passed |
| ruff, `npm run build` (with `tsc -b`), eslint, prettier on changed files | passed |
| Vitest: 14 related files (workout recovery, Train together, launch prompts, pop-ups, auto-save, finish queue, release notes) | 285 of 285 |
| Mobile: typecheck; jest for sync, workout, saved workouts, finish, session | passed; 167 of 169. The two failures in `savedWorkouts.test.tsx` also happen on the develop commit #688 started from, on this machine only |
| Trial merge with #693: no conflict; its sign-out tests and the sync tests | 87 of 87 |

Two expected values in `activeWorkoutSynchronizer.test.ts` gained the new field. No expected value in `mobile/` tests changed. The generated-sequences test lost its excuse for "finished without a revision", except for the older server.

**In the running app** (two phones, 390x844, sample account):
- Start, log, discard, start, finish: as before, one workout saved.
- One phone alone, all answers lost, finished offline: the server refuses once, the phone finishes again by itself, saved, no question.
- A discard that did not get through, then the next workout: no question, both phones show the next one.
- Phone A never heard back, B logged two sets, A finished offline: card "This workout changed on another device. Resume it and review the latest sets before saving." After **Review workout** A shows both phones' sets; finished again, one workout with A's 1 and B's 2 sets. Picture: `/tmp/relay-review/safe-removal/two/p6-review.png`.

## Known gaps
- Installed apps from before this release still end the other phone's sets, until they are updated.
- An updated app on an older server: as before (the server ignores the field).
- If the phone's storage lost its notes of the unanswered saves, one phone alone is asked to review instead of finishing by itself. Nothing is lost.
- Two phones ask in 482 of 1,600 bad-signal orders. All of these have another phone's sets in a workout that this phone discarded or finished without having seen them.
- Not changed, as decided: a training partner's correction after a lost answer.

## PR text
Title: **Finishing a workout keeps the sets another device logged**

> **Stacked on #688; merge that first.**
>
> If a phone lost its connection right after starting a workout, it could finish that workout later and silently end the copy another device had gone on logging in. Those sets were gone.
>
> - The app now says when no save of the workout was ever answered (`active_workout_unanswered`, optional). If the server still has a live copy, it refuses the finish. When that copy is just the phone's own save, the phone finishes again by itself. Otherwise the workout waits for review, and opening it brings both devices' sets together.
> - One phone alone no longer gets "Both devices changed" when it starts a new workout before the discard or finish of the last one got through.
> - Throwing away a workout that waits for review no longer ends the live workout on the other device.
>
> **Compatibility:** no migration. An older app sends no such field and is answered as before, so it can still end the other device's sets until it is updated. An older server ignores the field.
>
> **Tested:** every short order of logging, undoing, discarding and finishing on good, slow and lost connections, with one and two phones: nothing lost, nothing back; before, 101 of 1,600 two-phone orders lost sets. One phone is never asked. Also with the real API, and with two phones in the running app.
>
> Platforms: both (the rule is shared; no `mobile/` source changed)

Add the usual attribution lines.


# D17: finishing a workout keeps what another device logged in it

## Third round, after the second look: DONE at `7052b5f4` (24 Dec, 19:09 UTC)
- The clearing rule compares with what the finish saves, through the same functions: `finishedSet` (new, taken out of `checkWorkoutFinish`) and `finalizeWorkoutIdentity`. A name the app gave itself doesn't count as typed.
- Failing first, now fine: 192 finished workouts of every kind go through `checkWorkoutFinish` and `finishedWorkoutInput` and are recognised as saved; the generated sequences now hold cardio and partial-only sets, use the real payload and check that a draft equal to the saved one always goes. 12,000 per server kind: 0 faults (old rule, same generator: 363 and 234).
- PARITY.md line moved: no conflict with any of the 43 open PRs (merged one by one with `git merge-tree`).
- Checks: web 415 of 415 in 20 files, `tsc -b`, eslint, build, mobile typecheck, mobile jest 352 of 352 (`savedWorkouts.test.tsx` failed once in a first cold run and passed in the next three).
- Not changed, as before D17: a change here to the type, date, machine settings or machine photo alone goes without a question. In the PR text.


## Second round, after the review: DONE at `0387affd` (24 Dec, 18:40 UTC)
Pushed, worktree clean, servers stopped. PR text: `/tmp/relay-review/pr/finish-keeps.md`; pictures: `/tmp/relay-review/media/finish-keeps/`.

| Point | Result |
| --- | --- |
| 1. Sets logged here when another device finished, with or without a finish here | Fixed in `savedWorkoutMatchesOldDraft`: the draft goes by itself only when the saved workout is the same (entered sets, notes, name, order, supersets). `AppFinishedElsewhere.test.tsx` runs the whole App: 5 pass; of the first 4, 3 fail with the old rule |
| 2. Failed look after a refused finish | Repeated until the server answers; in the shared function, so the native sender has it too |
| 3. Discard refused with 500, 422, 429 | No longer blocks finishing the next workout |
| 4. "Keep this device" leaves shared sets in two workouts | Not changed (the sync does not know the saved workout). Named in the PR text and the technical reference |
| 5. Generated sequences through the App's rule | Done, also with second tabs and with the question answered. 12,000: 0 faults; 366 with the old rule. Older server, 12,000: 0 |
| Second tab | In the sequences, and one App test: the answer in one tab settles the other |

**Found by the new sequences and fixed:** while a refused finish waited for its review, "Keep this device" on the next workout did nothing and the question came back every time (named test added).

**Checks on this code:** orders 64,000 one phone (0 asked, 0 lost), 3,200 two phones (964 asked, 0 lost); 656 sequences on the real API, 0 faults; running app, two phones, finished elsewhere and waiting finish; vitest 430 of 430 in 25 files; mobile typecheck, jest 352 of 352 (the two `savedWorkouts.test.tsx` failures are gone on the quiet machine); `tsc -b`, eslint, prettier, build. No backend file changed since `059dbbd4`, so pytest was not repeated. Merges without conflict with `feature/sign-out-keeps-workout` and `feature/no-half-saves`. Release note placed with note-anchor.py.

**Left:** open the PR (GitHub's checks start with it) and an independent look at `059dbbd4..0387affd`.

**Known gap, small:** a refused finish that is opened for review closes by itself when three things meet: its last save had arrived without an answer, the person had typed the duration by hand before that save, and another device ended the workout after seeing it. The other device had every set, so nothing unseen is lost. Read in the code, not reproduced in the app.

---

First round, as reported on `059dbbd4` (its PR text is replaced by the file above):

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


**Merge #688 first.** This branch contains its commits. Planned as [D17 in the review's change list](https://github.com/ejbolts/Relay/blob/a4874771b99b69dfb3f413ab357b2dcce0f969fd/docs/reviews/2026-12-24-app-review/CHANGES.md#d17-finishing-a-workout-keeps-what-the-other-device-logged).

## What changed and why

Two devices, one workout, a bad connection: sets logged on one of them could disappear without a word.

- **Sets logged offline stay when another device finishes the workout.** Before, the phone cleared its own version as soon as it saw the workout was saved, whatever sets it held. Now it clears it only when the saved workout is what finishing here would have saved, and asks otherwise. That includes the machine each set was done on, its settings, the date and a type you chose.
- **Finishing no longer ends sets the phone never heard of.** If no save of a workout was ever answered, the finish now says so. The server refuses it while it still has a live copy. If that copy is only the phone's own save, the phone finishes again by itself; otherwise the workout waits for review with both devices' sets.
- **Fewer needless questions on one phone.** Starting the next workout before a discard or finish got through no longer brings up "Both devices changed".
- **No false "changed on another device".** If the check after a refused finish gets no answer, the phone checks again.
- A discard the server refuses no longer blocks finishing the next workout, and a choice is kept while an earlier workout still waits for review.

## How it looks

| Another device finished it; this one logged two more sets offline | A finish that waits for review |
| --- | --- |
| <img width="250" alt="The question which version to keep: this device in progress, other device ended" src="https://raw.githubusercontent.com/ejbolts/Relay/6e350bcf342d15f9d51bc64d916df1d6a09865a1/app-review-2026-12-24/finish-keeps/question-after-390x844.jpg"> | <img width="250" alt="Home with the finished workout waiting for review" src="https://raw.githubusercontent.com/ejbolts/Relay/6e350bcf342d15f9d51bc64d916df1d6a09865a1/app-review-2026-12-24/finish-keeps/review-after-390x844.jpg"> |

No screen is new. Before, the question said "Ended" on both sides and "Keep this device" kept nothing.

## How it was checked

- 12,000 generated sequences on one to three devices, with second tabs, reopened apps and lost answers. They now also go through the app's own clearing rule and answer the question: no typed set lost, none in two workouts without a question, and a workout equal to the saved one always goes by itself. With the old rule, 363 of them fail. Another 12,000 with an older server behind the new app: no fault beyond what an older server can't see.
- 656 more sequences against the real API: no fault.
- Every short order of logging, undoing, discarding and finishing on good and bad connections. An independent review ran them again: 32,000 on one phone, none lost and none asked; 1,600 on two phones, none lost.
- Through the whole app: finished elsewhere, both answers, a waiting finish, a second tab. Three of these tests fail with the old rule.
- 192 finished workouts with every kind of name and set (cardio in the mix, only partial reps, ticked but empty): each is recognised as saved.
- Two phones in the running app with a sample account; the review went through every answer to the question.
- 432 related web tests, 352 mobile tests, the related server tests, typechecks, lint and build.

- The reviewer looked three times. The first look found three ways a set could still be lost, the second none. The third checked the last fix: the finish sends exactly the same workout as before in 60,000 generated states.
- Not tested: version 1.4.2 on the other phone, and Train together.

**To try it:** open one workout on two devices. Take one offline and log two sets. Finish on the other, then reconnect the first.

## Found by a later outside review

A phone could lose the machine you recorded. If another device finished the workout with the same weights and reps before the machine arrived there, this phone took its own version for "already saved" and dropped the machine and its settings. Now Relay compares the machine of every set by the same rule as finishing (a single machine on the exercise counts for its sets), then its settings, the date and a chosen type, and asks when one is missing. The same machine recorded in another way, or merged since, doesn't bring up a question.

Checked with the reviewer's test and seven new ones (four fail without the fix, three guard against needless questions) and 24,000 generated sequences that now also record machines: no fault, while the old rule loses a machine. The long run was before the last two small commits (merged machines, settings without a set); the tests and GitHub's checks pass on the final code. It was then tried on two phones in the running app, with #731 included: a machine recorded only here brings up the question, "Keep this device" saves it with both sets, "Use other device" leaves the finished workout as it is, and one phone alone asks nothing.

## Risks

- **"Keep this device" saves a workout of its own.** Sets both devices had are then in both workouts, and count twice until you delete one. The question doesn't say so yet.
- **The question can flash up.** When both phones hold the same sets, it can show for 2 to 3 seconds after reconnecting, until the list of workouts is back; then it closes by itself. Choosing "Keep this device" in that moment and finishing saves the workout twice. A follow-up change makes it wait for the list.
- Older apps send no such note and are answered as before, so they can still end another device's sets until they are updated. An older server ignores it.
- The question can come up when two versions differ only in a note, the name, the order, a superset, a machine or its settings, the date or a type chosen by hand. Rests, targets, bodyweight and the duration never bring it up, because Relay fills them in by itself. A machine's saved settings are filled in too, a moment after you pick it; if the other device finishes in that moment, Relay asks.
- If a machine was deleted from the account meanwhile, the question comes up although the finished workout can't hold it any more.
- No migration.

Platforms: both (shared rules; no `mobile/` source changed). The clearing rule is only in the web app; the native app leaves this to the sync.

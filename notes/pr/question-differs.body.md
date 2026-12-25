**Merge #719 first.** This branch contains its commits. No server change and no migration. Planned as [D21 in the review's change list](https://github.com/ejbolts/Relay/blob/a4874771b99b69dfb3f413ab357b2dcce0f969fd/docs/reviews/2026-12-24-app-review/CHANGES.md#d21-the-question-about-two-devices-says-what-each-has).

## What changed and why

When one device had ended a workout that was still open on another, the question which version to keep said only "In progress / Ended". You couldn't see which sets "Use other device" would drop.

- **It lists what only one side has:** sets, the machine with its settings, notes, the name, type and date, the order and supersets. Relay compares with the finished workout. If there is none, for example after a discard, it lists everything entered in the version that is still open.
- **It says what each button does.** Keep this device: carry on here as a separate workout; sets in both count twice. Use other device: close it here and delete what only this device has.
- **A saved workout opened again** is compared with the saved one, and the question says that finishing here replaces it and deletes what only that one has. That one's own notes, machine, name and order are listed too. If that version can't be read in time, it says that anything added there is deleted.
- Sets are named as in the logger: working sets by their number, others as warm-up, drop set or attempted.
- **It no longer flashes up when nothing is missing.** With the same sets on both phones it could show until the list of workouts had arrived, and "Keep this device" in that moment stored the workout twice. Now Relay reads the finished workout first unless it has it already, for 5 seconds at most (15 while the app opens), and then asks as before. Finish pressed meanwhile shortens that to 2 seconds.
- In large text the buttons no longer cut off their labels. On a low screen or in large text the title and buttons scroll along, so that they don't cover the question.

## How it looks

| | Before | After |
| --- | --- | --- |
| Finished elsewhere, more sets here | <img width="250" alt="The question with only In progress and Ended" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/finished-light-before-390x844.jpg"> | <img width="250" alt="The question with the sets only this device has and what each button does" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/finished-light-after-390x844.jpg"> |
| Both sides have something the other lacks | <img width="250" alt="The same short question" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/both-light-before-390x844.jpg"> | <img width="250" alt="Name and sets of this device and of the finished workout" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/both-light-after-390x844.jpg"> |
| A saved workout opened again on both | the same short question (no picture) | <img width="250" alt="What only this device and only the saved workout has, and that finishing replaces the saved workout" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/resumed-light-after-390x844.jpg"> |
| A long list, dark | <img width="250" alt="The same short question in dark" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/long-dark-before-390x844.jpg"> | <img width="250" alt="A long list of sets, scrolling with the buttons in view" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/long-dark-after-390x844.jpg"> |

## How it was checked

- **Tests:** 460 of 461 related web tests passed before the last sentence was added; the 24 about the question pass on the final code. The other one, which switches between all workout types, ran into its own 30-second limit on the busy machine; it isn't changed here and passed on a quiet one the day before. The native app's sync tests (18) pass with the changed rule. New tests cover the lists and texts, a workout opened again, the set names, the waiting and its limits, and Finish while the question waits. Type check, lint and build pass.
- **An independent review** found six faults in the first version, one of them serious (a workout opened again). All are fixed, and the reviewer checked them again in the running app and recommends merging. The sentence for a version that can't be read in time came after that, with a test.
- **In the running app, with sample data:** each button pressed once, in three states, and the server read afterwards.

| State | Keep this device | Use other device |
| --- | --- | --- |
| Finished elsewhere, more sets here | open here and on the server with all its sets; the finished workout is unchanged | nothing open; the finished workout is unchanged |
| Opened again on both, finished elsewhere with another set | open here; Finish asks once more, and "Keep my version" then replaces the saved workout, the other device's set is gone | nothing open; the saved workout keeps the other device's set |
| Ended here, more sets on the other | nothing open | open here with the other device's sets |

- **The flash:** with equal sets the question never came up, neither while the app opened nor with it open. Before this change it did, with the app open.
- **Finish while the question waits:** with the list of workouts never answered, the question came 3 seconds after pressing Finish, together with the message that points to it.
- **Layout:** the question at 320 to 440 px, normal and 200 % text: nothing runs out sideways.

**To try it:** open one workout on two devices. Take one offline and log two sets. Finish on the other, then reconnect the first. Then do the same with equal sets on both: nothing should come up.

## Found by a later outside review

- **A lost machine.** If another device finished the workout without the machine you recorded here, the machine went without a question. #719 now keeps this version and asks; this change names the machine and its settings, for example "Leg Press · machine: Leg Press by the window · Seat 4".
- **Notes only the saved workout had.** For a workout opened again, the question listed only what was missing there. A note written on the other device wasn't listed, and nothing said that finishing here deletes it. Now both directions are compared, for notes and also for the name, single sets, removed exercises, machine, order and supersets. A separate new workout deletes nothing, so its texts are unchanged.

Checked with the reviewer's two tests and eleven new ones (all but two fail without the fix). One compares 500 generated pairs of versions: whenever Relay asks, something is listed, and nothing is listed when nothing differs. **Then on two phones in the running app,** with one phone's connection cut while the other finished:

| Case | What happened |
| --- | --- |
| A workout opened again, notes written only on the other phone | Both notes were listed as "Only in the saved workout". After "Keep this device" and Finish, Relay asked once more, and the saved workout was replaced, as the question had said |
| Machine recorded only here, Keep this device | The machine was listed, kept and saved with both sets |
| Machine recorded only here, Use other device | Closed here, the finished workout unchanged |
| One phone alone | No question, and the machine was saved |

| 320 px | 390 px |
| --- | --- |
| <img width="250" alt="The question at 320 pixels, with a note that only the saved workout has" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/notes-light-after-320x640.jpg"> | <img width="250" alt="The question at 390 pixels, with two notes only the saved workout has and a set only this device has" src="https://raw.githubusercontent.com/ejbolts/Relay/cb3c4b39cee0b55a0f11d1faedeec30fcb0d3cc3/app-review-2026-12-24/question-differs/notes-light-after-390x844.jpg"> |

Nothing runs out sideways at 320, 360, 390 and 440 px. The other pictures above are from before this change.

## Risks

- On a slow connection the question can come up to 5 seconds later (15 while the app opens). The workout stays on the device meanwhile, and Finish waits for the question too.
- A machine used for the very first time is listed as "A saved machine", because Relay takes the names from saved workouts here.
- With two different workouts open, the question is as before.
- At 320 px and 200 % text the close button covers part of the title, as before; every popup shares that header.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ through the shared rule the native app now lists the sets of the version that is still open, with "Ended" for the other device. It doesn't yet compare them with the finished workout, wait for it or explain the buttons. No `mobile/` source changed.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

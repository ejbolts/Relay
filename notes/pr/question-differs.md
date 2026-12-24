**Merge #719 first.** This branch contains its commits. No server change and no migration. Planned as {{plan:D21|D21 in the review's change list}}.

## What changed and why

When one device had ended a workout that was still open on another, the question which version to keep said only "In progress / Ended". You couldn't see which sets "Use other device" would drop.

- **It lists what only one side has:** sets, notes, the name, the order. Relay compares with the finished workout. If there is none, for example after a discard, it lists everything entered in the version that is still open.
- **It says what each button does.** Keep this device: your version goes on as a workout of its own, the finished one stays, and sets in both count twice. Use other device: what only this device has is removed.
- **It no longer flashes up when nothing is missing.** With the same sets on both phones it could show until the list of workouts had arrived, and "Keep this device" in that moment stored the workout twice. Now Relay reads the finished workout first, for 5 seconds at most (15 while the app opens), and then asks as before.
- In large text the buttons no longer cut off their labels. On a low screen or in large text the title and buttons scroll along, so that they don't cover the question.

## How it looks

| | Before | After |
| --- | --- | --- |
| Finished elsewhere, more sets here | {{img:/tmp/relay-review/media/question-differs/finished-light-before-390x844.png|The question with only In progress and Ended}} | {{img:/tmp/relay-review/media/question-differs/finished-light-after-390x844.png|The question with the sets only this device has and what each button does}} |
| Both sides have something the other lacks | {{img:/tmp/relay-review/media/question-differs/both-light-before-390x844.png|The same short question}} | {{img:/tmp/relay-review/media/question-differs/both-light-after-390x844.png|Name and sets of this device and of the finished workout}} |
| A long list, dark | {{img:/tmp/relay-review/media/question-differs/long-dark-before-390x844.png|The same short question in dark}} | {{img:/tmp/relay-review/media/question-differs/long-dark-after-390x844.png|A long list of sets, scrolling with the buttons in view}} |

## How it was checked

- **Tests:** the related web tests (444) and the native app's workout and session tests (352) pass. After one last fix to the question, its own tests and the sync tests ran again (49 pass). New tests cover the lists and texts, the waiting, its limit, and that nothing is asked once both sides have ended; the ones for the waiting and for both sides ended fail without the change. Type check, lint and build pass.
- **In the running app, with sample data:** each button pressed once, in two states, and the server read afterwards.

| State | Keep this device | Use other device |
| --- | --- | --- |
| Finished elsewhere, more sets here | open here and on the server with all its sets; the finished workout is unchanged | nothing open; the finished workout is unchanged |
| Ended here, more sets on the other | nothing open | open here with the other device's sets |

- **The flash:** with equal sets the question never came up, neither while the app opened nor with it open. Before this change it did, with the app open.
- **Layout:** the question at 320 to 440 px, normal and 200 % text: nothing runs out sideways.

**To try it:** open one workout on two devices. Take one offline and log two sets. Finish on the other, then reconnect the first. Then do the same with equal sets on both: nothing should come up.

## Risks

- On a slow connection the question can come up to 5 seconds later (15 while the app opens). The workout stays on the device meanwhile, and finishing it then says "Resolve the workout sync conflict before finishing."
- With two different workouts open, the question is as before.
- At 320 px and 200 % text the close button covers part of the title, as before; every popup shares that header.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ through the shared rule the native app now lists the sets of the version that is still open. It doesn't yet compare them with the finished workout, wait for it or explain the buttons. No `mobile/` source changed.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

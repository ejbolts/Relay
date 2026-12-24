**Merge the pull request for `feature/finish-keeps-other-device` first.** This branch contains its commits.

## What changed and why

When one device had ended a workout that was still open on another, the question which version to keep said only "In progress / Ended". You couldn't see which sets "Use other device" would drop.

- **It lists what only one side has:** sets, notes, the name, the order. Relay compares with the finished workout. If the workout was discarded elsewhere, it lists everything entered in the version that is still open.
- **It says what each button does.** Keep this device: your version goes on as a workout of its own, the finished one stays, and sets in both count twice. Use other device: what only this device has is removed.
- **It no longer flashes up when nothing is missing.** With the same sets on both phones it showed for some seconds until the list of workouts had arrived. "Keep this device" in that moment stored the workout twice. Now it reads the finished workout first, for 5 seconds at most (15 while the app opens), and then asks as before.
- In large text the buttons no longer cut off their labels, and the whole question scrolls instead of a small list inside it.

## How it looks

| | Before | After |
| --- | --- | --- |
| Finished elsewhere, more sets here | {{img:/tmp/relay-review/media/question-differs/finished-light-before-390x844.png|The question with only In progress and Ended}} | {{img:/tmp/relay-review/media/question-differs/finished-light-after-390x844.png|The question with the sets only this device has and what each button does}} |
| Both sides have something the other lacks | {{img:/tmp/relay-review/media/question-differs/both-light-before-390x844.png|The same short question}} | {{img:/tmp/relay-review/media/question-differs/both-light-after-390x844.png|Name and sets of this device and of the finished workout}} |
| A long list, dark | {{img:/tmp/relay-review/media/question-differs/long-dark-before-390x844.png|The same short question in dark}} | {{img:/tmp/relay-review/media/question-differs/long-dark-after-390x844.png|A long list of sets, scrolling with the buttons in view}} |

## How it was checked

- @@CHECKS@@

**To try it:** open one workout on two devices. Take one offline and log two sets. Finish on the other, then reconnect the first. Then do the same with equal sets on both: nothing should come up.

## Risks

- A person with a very slow connection waits up to 5 seconds (15 while the app opens) for the question. The workout stays on the device meanwhile, and finishing it says that the conflict has to be resolved first.
- When both devices have a different workout open, the question is as before.
- No server change, no migration.

Platforms: web. The native app lists the sets of the open version too, through the shared rule. It doesn't yet compare them, wait or explain the buttons (recorded in `mobile/PARITY.md`; no `mobile/` source changed).

Suggestion, not tested on Android/iOS: the same comparison would fit the native sheet.

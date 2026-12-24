**Merge #686 and #696 first** (#686 needs #682). This branch contains their commits. Planned as {{plan:C10|C10 in the review's change list}}.

## What changed and why

Correcting a saved workout could quietly take away a border or a badge. Deleting a workout already warned you; editing one did not.

- **Relay now shows what you would lose and asks first.** "Keep editing" changes nothing and leaves you in the editor with your entries. "Save anyway" saves.
- **Most edits never ask:** notes, and sets added to today's workout, save as fast as before.
- It also asks when a set in an *older* workout grew or was added, because that can turn a later record into a tie.

## Before and after

Lowering a squat that had earned a border:

| Before: saved without a word, the border is gone | After: Relay asks | After "Keep editing" |
| --- | --- | --- |
| {{img:/tmp/relay-review/media/edit-warning/save-border-saved-before-360x780.png|Before: the workout is saved and the border is gone}} | {{img:/tmp/relay-review/media/edit-warning/save-border-question-after-360x780.png|After: the question names the border}} | {{img:/tmp/relay-review/media/edit-warning/save-border-kept-open-after-leaving-390x844.png|After Keep editing: the editor with all entries}} |

| A badge, 390 x 844 | Dark | 440 x 956 | A later record |
| --- | --- | --- | --- |
| {{img:/tmp/relay-review/media/edit-warning/save-badge-question-after-390x844.png|The question for a badge}} | {{img:/tmp/relay-review/media/edit-warning/save-border-question-after-dark-390x844.png|The question in the dark theme}} | {{img:/tmp/relay-review/media/edit-warning/save-border-question-after-440x956.png|The question at 440 pixels}} | {{img:/tmp/relay-review/media/edit-warning/save-later-record-question-after-390x844.png|The question when an older set grew}} |

## Earned rewards are kept

No requirement changes. This only adds a question before an edit that costs you something.

## How it was checked

- In the running app for borders and a badge, with both answers, at 18 widths from 320 to 690, light and dark, offline, with lost answers, and with another device saving at the same time.
- An independent reviewer found two faults, both fixed with tests that failed before. The list could miss a border when another device saved at the same moment. And "Keep editing" could leave you outside the editor after pressing Back on a slow connection.
- 94 related server tests and 79 related web tests, typecheck, lint and build.

**To try it:** save a workout with a squat heavy enough for a new Squat Club border. Edit it, lower the weight and tap Save.

## Risks

- For a very long history, lowering something, or adding to an older workout, takes about 0.2 seconds more work on the server.
- One rare case is still not asked: raising the first set in the very first session of an exercise can take First PR away.
- Older apps and the native app save without asking, as today.
- Found on the way, older and not changed here: joining a Train together session while an edit is being saved can drop the typed corrections. The stored workout stays. This gets a change of its own.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the rule for when to ask is in a shared file, so the native app can use it. It still needs its own question screen.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

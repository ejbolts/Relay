**Merge #722 and #727 first.** This branch contains their commits, and one on top of #722 that keeps the newer saved workouts when an older read answers last. #733 also takes a deleted workout off the calendar while its Undo shows; both together count each deletion once. Web only. Planned as {{plan:E2|E2 in the review's change list}}.

## What changed and why

On a slow connection, Relay shows what is saved on the phone when the server hasn't answered after 4 seconds. That also happened straight after a save. So a change was there for a moment, and then the old number came back for up to 30 seconds. It looked as if the save was lost.

- **After a save, never the old numbers:** the app remembers when this phone last saved something. A saved copy from before that moment no longer replaces what is on screen. The app keeps waiting for the server, with its usual sign that it is loading.
- **A deleted workout stays away:** out of the lists, off the calendar and out of the workout count, from the moment the deletion is sent until the server has answered. If the server refuses it, or its answer is lost, the workout comes back at once.
- **Also after closing the app:** closing Relay while Undo still shows sends the deletion, as before. When you open it again, the workout no longer reappears.
- **Merged or renamed exercises:** the new name shows everywhere at once, also in your workouts.
- **Edited or deleted cardio sessions:** they show at once, and the form no longer waits until everything has been read again.
- **An answer that comes late never wins:** when two reads cross on a slow line, the one asked for last is kept, on the phone and for check-ins also on screen.

**Without a connection** the saved copy still opens at once.

**One limit:** if the server is reachable but doesn't answer, the app waits up to 20 seconds instead of 4 before it shows a copy from before your last save. This only happens until one answer has come in after a save, and only on a screen that has nothing to show yet.

## How it was checked

In the running app with the sample accounts. Every read took 10 seconds, or only the list of workouts did:

| After this | Before | Now |
| --- | --- | --- |
{{CASES}}

| Special case | Result |
| --- | --- |
{{SPECIAL}}

- **The browser's own Back button:** {{BACK}}
- **On a normal connection:** {{NORMAL}}
- **New tests:** {{TESTS}}
- **Start of the app:** {{BYTES}}
- **Merging:** {{MERGE}}

**To try it:** {{TRY}}

## Risks

{{RISKS}}

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the two rules are in shared files without browser code (`savedCopyAge.ts` and `savedExercise.ts`). The native app has its own saved copies and doesn't use them yet. This is recorded in `mobile/PARITY.md`.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

🤖 Generated with [Claude Code](https://claude.com/claude-code)

https://claude.ai/code/session_01E9xbzb9pEeMXiruaH5hW1y

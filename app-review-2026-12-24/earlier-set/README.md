# Ask before raising an earlier set takes a first session's record

Pictures for [#757](https://github.com/ejbolts/Relay/pull/757), with its full text.

**Merge #713 and #728 first**, and what they need before them (#720 and its own). Their commits are in this branch, so until then their changes show up here too. Found by an outside review of #713, which had listed the first case as a known gap.

## What changed and why

Your first session of an exercise: 60 kg × 5, then 65 kg × 5. The second set beats the first, so you earn the badge **First PR**. Later you correct the first set to 70 kg. Now the second set beats nothing, and the badge was gone without a word.

#713 asks before an edit costs you a border or badge, but it only expected that from a bigger set when you had done the exercise again on a later day. **Now Relay also asks in these cases:**

- **A bigger set ahead of another one** in the same session, when no earlier session set a best to beat.
- **More than 30 reps.** Records compare up to 30, so correcting 28 to 32 took the record away.
- **A run too fast to be true.** Typing 52 km instead of 5.2 made the run count for nothing, and a pace badge could go.

| #713 | With this change |
| --- | --- |
| Saves at once, First PR is gone | Asks first. "Keep editing" changes nothing, "Save anyway" saves |
| | <img width="250" alt="The question Save these changes, with You will lose this badge, First PR, and the buttons Save anyway and Keep editing" src="first-pr-question.jpg"> |

**Most edits still save straight away.** Once an earlier session set a best, a bigger set can't cost a record in its own session, so Relay doesn't look. A bigger last set, or one added at the end, doesn't lead to a look either.

## Earned rewards are kept

No requirement changes. This only adds a question before an edit that costs you something.

## How it was checked

- **In the running app,** the example above. With #713 alone the badge disappears. With this change Relay asks, nothing changes before the answer, and the badge goes only after "Save anyway".
- **Random edits against the server's own record rule:** 240,000 edits that make sets bigger, add or tick them. More than 10,000 of them take a record away, and Relay now looks at every one. In the first half, #713 alone missed 1,021 of 7,529.
- **An independent reviewer** tried to break it with random edits of its own, including assisted lifts and typing mistakes in distances, and with the real server. It found the cases with more than 30 reps and with runs that are too fast. After those were closed, it had 100,000 new edits checked: 4,253 cost something, none was missed.
- **New tests:** 14 of them fail without the change.
- 943 related web tests, the typecheck, eslint and Prettier. With all 81 open pull requests merged together, 3,883 related web tests pass.
- No conflict with any open pull request.

**To try it:** with a new exercise, log a workout with 60 kg × 5 and 65 kg × 5. Edit it, make the first set 70 kg and tap Save.

## Risks

- One very rare case is still not asked: an assisted lift on a machine with a weight factor, when an earlier session logged so much help that it exceeded your body weight.
- For a very long history, such an edit takes about 0.2 seconds more work on the server, as the other edits that Relay checks do.
- Older apps and the native app save without asking, as today.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app doesn't ask before an edit yet (recorded in `mobile/PARITY.md`). The rule is in a shared file (`editAwardLoss.ts`), so it can use it as it is.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

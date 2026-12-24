**Merge #714 and #716 first**, and #695. Their own order: #691 before #714; #682, #686, #696 and #713 before #716. This branch contains all their commits and already settles where they meet, so no conflict is left to solve by hand. Planned as [D9 in the review's change list](https://github.com/ejbolts/Relay/blob/30bc502417e241ec975dd6eeda0841c88408f992/docs/reviews/2026-12-24-app-review/CHANGES.md#d9-right-records-on-assisted-and-bodyweight-lifts).

## What changed and why

**On an assisted lift, the weight you type is help. Relay read it as weight lifted.** So 60 kg of help beat 20 kg, and getting stronger never set a record. Now less help is the better set:

- **Records:** less help or more reps can be a record, more help can't.
- **The lift's own page:** best set, chart, estimated 1RM and sessions. The estimated 1RM is your body weight less the help.
- **While you train:** the line under the sets says "Least help 20 kg · 0.76× BW (83.3 kg)". It used to say 0.72× BW for a set with 60 kg of help.
- **Suggestions:** Relay no longer tells you to try more help.

Two more faults in records:

- **Pull-ups, dips and push-ups with the weight left empty** could never set a record. Empty now counts as 0 kg added.
- **The same set in pounds, once imported and once typed,** counted as a new record. It is now a tie.

## Before and after

| | Before | After |
| --- | --- | --- |
| 60 kg of help, after 30 kg the day before | <img width="250" alt="Before: 60 kg of help is an all-time record at 0.72 times body weight" src="https://raw.githubusercontent.com/ejbolts/Relay/7293768909eb4a5515c552ca7c59446057a169e8/app-review-2026-12-24/records-assisted/logger-ratio-60-before-390x844-light.jpg"> | <img width="250" alt="After: no record, and the line says least help 60 kg, 0.28 times body weight" src="https://raw.githubusercontent.com/ejbolts/Relay/7293768909eb4a5515c552ca7c59446057a169e8/app-review-2026-12-24/records-assisted/logger-ratio-60-after-390x844-light.jpg"> |
| The lift's page, same training | <img width="250" alt="Before: the top set is the one with 55 kg of help" src="https://raw.githubusercontent.com/ejbolts/Relay/7293768909eb4a5515c552ca7c59446057a169e8/app-review-2026-12-24/records-assisted/page-top-before-390x844-light.jpg"> | <img width="250" alt="After: the top set is the one with 20 kg of help, and the line falls as you improve" src="https://raw.githubusercontent.com/ejbolts/Relay/7293768909eb4a5515c552ca7c59446057a169e8/app-review-2026-12-24/records-assisted/page-top-after-390x844-light.jpg"> |

## Earned borders and badges are kept

Records are worked out again once, at the first start with this version. Record Breaker, Hat-trick, Old Rival and First PR count records, so some could have been lost. **Every account keeps what it has, worn or pinned as before, with its date,** also after restoring a backup on another server. Old records are kept for awards only and shown nowhere. Deleting that training, or taking the lift out of it, still costs the award, with the warning first. The question from #713 now also comes when you correct the help on an assisted lift, because more help can cost a record.

## How it was checked

An independent reviewer went through it three times, the last time on exactly this version, with the other branches merged in:

- **17 sample accounts, in five versions of their training** (as it is, empty weights, assisted lifts, a mix, pounds), with the collection opened before or never: no border or badge lost, no date moved. Accounts as they are: no record changed either.
- **All changed records are right:** 248 on assisted lifts, 23 with empty weights, 22 in the mix, 1 in pounds. They were compared with a second way of working them out: none missing, none extra.
- 50 accounts from version 1.4.2: nothing lost or moved. The phone and the server agree on 400 random histories.
- **In the logger:** 60 kg of help reads "0.23× BW", and added weight, pounds, last time's sets and the record message are right. The question before a correction costs you an award came once in six edits, for the one that really costs one.
- **One test corrected on the way:** a cardio test on `develop` could fail the whole web run by chance, because the test browser cannot scroll. It now has a stand-in for that and checks that the form is scrolled to. The app did not change for it.

**To try it:** you need a body weight on file. Add an exercise called "Assisted Pull-up" and save 30 kg x 8. Then log 60 kg x 8 (no record) and 20 kg x 8 (record).

## Risks

- At 320 px, two long decimals in kilograms ("Least help 62.25 kg · 0.21× BW (78.35 kg)") take two lines, as with "Heaviest" in #695.
- An assisted lift is known by the word "assisted" in its name. With a barbell, dumbbell or another free weight as equipment, the weight still counts as weight.
- Without a body weight on file, assisted lifts set no record.
- The first start after the update takes a little longer, once (0.3 s of processor time per sample account).
- Volume and the friends' ranking still count help as weight. Home's "Up next" can still show the set with the most help when it repeats an earlier workout.
- **Going back a release:** restore the database backup from before the update. After `alembic downgrade` by hand instead, delete the server settings `record_rule_since` and `derived_data_fingerprint` before updating again. This is in `docs/TECHNICAL-REFERENCE.md`.
- **Database:** no migration here, so #688 with its migration 0076 can be merged before or after this one; the chain stays 0075, 0076.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app gets the right records, best values and planned sets, because the rules are shared or on the server. Five places on its screens still read help as weight, among them the ratio under a set and the "try" hint. Each needs one more argument in a call; they are listed in `mobile/PARITY.md`.

Platforms: both (mobile gap recorded in mobile/PARITY.md)

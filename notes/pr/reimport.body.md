**Merge #691, #697 and #707 first.** This branch contains their commits. No migration. Planned as [D3 in the review's change list](https://github.com/ejbolts/Relay/blob/a4874771b99b69dfb3f413ab357b2dcce0f969fd/docs/reviews/2026-12-24-app-review/CHANGES.md#d3-a-newer-export-never-doubles-workouts).

## What changed and why

If you import from Strong, Hevy or a spreadsheet, rename or merge an exercise and later import a newer export, Relay added your whole history a second time.

- **Relay remembers what an import brought in:** which exercise each name became, and which sessions it had. A newer export adds only the new workouts, also after a rename, a merge or a match made by hand.
- **Deleted stays deleted, corrected is not doubled.** The review says how many sessions you deleted, and one box adds them again.
- **Not sure is never skipped.** If only the day and the sets match a workout you have, the review names it and adds it, unless you tick the box that leaves such sessions out.
- **The review says what it can't know:** sessions from before or around your last import come in again if you corrected or deleted them before Relay remembered this.
- **New sessions are listed first**, and the warnings are readable in light mode. They were dark on dark.

| Width | Before | After |
| --- | --- | --- |
| 390 x 844 | <img width="250" alt="Before: all four sessions are added and the renamed exercise is made anew" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-before-390x844.jpg"> | <img width="250" alt="After: one new session, two skipped, the deleted one stays deleted" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-after-390x844.jpg"> |

| 360 x 780 | 390 x 844 | 440 x 956 |
| --- | --- | --- |
| <img width="250" alt="Sessions that look like ones you have, with the box and both warnings, at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-similar-after-360x780.jpg"> | <img width="250" alt="The same review at 390 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-similar-after-390x844.jpg"> | <img width="250" alt="The same review at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-similar-after-440x956.jpg"> |

| Box ticked | Dark theme | Deleted session added again |
| --- | --- | --- |
| <img width="250" alt="Six lookalikes left out, the new sessions listed first" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-left-out-after-390x844.jpg"> | <img width="250" alt="The same review in the dark theme" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-left-out-dark-440x956.jpg"> | <img width="250" alt="The deleted session is added again" src="https://raw.githubusercontent.com/ejbolts/Relay/15ea405253004d27d854576f1c20032c3832e33f/app-review-2026-12-24/reimport/import-review-add-again-after-390x844.jpg"> |

## Found by a later outside review

Delete an imported workout, bring it back with the box, then import a newer file that also has a second workout with the same day and sets: the second one was left out as "deleted". Now a workout that was brought back counts once, so the second one is added, and importing again adds nothing. Undoing the import that brought it back deletes the workout again, and it stays out. If two such workouts were deleted and one came back, the other stays deleted.

Two such workouts also keep their own names now. Before, "Morning" could come in twice and "Evening" not at all.

Checked with the reviewer's test and 35 new ones for all file types, backups, merged exercises and undos in different orders; most of them fail without the fix. No migration. It is not slower: with 2,029 workouts, a first review took 1.9 s of processor time, the import 12.2 s and bringing everything back 11.2 s, against 1.7 to 2.5 s, 12.3 to 16.2 s and 11.0 to 17.3 s before (one run after, two before, on a busy machine).

## How it was checked

- An independent reviewer looked twice. The first look found real workouts left out, because only their numbers matched another exercise: 103 of 450 in files with one exercise each. The second look found 0 of 450.
- The reviewer's random histories in the second look (renames, merges, edits, deletes, undos, whole and partial files, imports from before this release): 28 histories with 119 imports and no fault. 26 sessions were doubled for a known reason and with the warning, 2 without it (see Risks).
- Undo takes back exactly what the import added, with and without the box.
- The real 1.4.2 web app on this server shows both warnings and lists new sessions first.
- Speed with a long history, one run each, #707 and then this: first review 1.50 and 1.24 s of processor time, import 10.5 and 9.3 s, a second review 2.53 and 2.69 s. No clear difference.
- The reviewer's last points were fixed after the second look: the warning now also covers the day of the last import and the day after, one sentence is shorter, and the warnings box is higher. On that final version the 22 web tests of the import and the two server test files for repeated imports pass, and the pictures were taken from it. The reviewer has not seen it.

**To try it:** import a CSV in Settings > Data & connections, rename one of its exercises, delete one of its workouts, add a day to the file and import it again. The review offers one new session.

## Risks

Medium: this decides which sessions are skipped. It never deletes or changes a workout.

- Imports from before this release remembered nothing, so workouts corrected or deleted since can come in once more with the next import. The review says so, except in one rare case: the same file is now chosen as another app's.
- A session changed in the other app after the import comes in as a new workout, as before.
- Two exercises matched to the same Relay exercise from separate files, with the same day and sets, count as one workout, as before.
- For one kind of old data Relay can't tell a workout that was brought back from a second one with the same sets. Then it offers the workout once more, and the review says why. No released version saved such data.
- History that is already doubled is not cleaned up. Undoing the second import in Import history removes it.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ import the same file twice in the native app and read the review. It shows the new texts from the server and lists new sessions first. The two boxes are not there yet (`mobile/PARITY.md`); matching the exercise has the same effect as leaving lookalikes out.

Platforms: both (server and shared texts); the two boxes are web only (mobile gap recorded in mobile/PARITY.md)

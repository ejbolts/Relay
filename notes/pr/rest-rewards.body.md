**Merge #682 first.** This branch contains it, because both change how rewards are worked out. Until then its lines show up here too. Planned as [C2 in the review's change list](https://github.com/ejbolts/Relay/blob/67bce048e6505a078d94cb5917fd52fafc113120/docs/reviews/2026-12-24-app-review/CHANGES.md#c2-rewards-that-allow-rest-illness-and-travel).

## What changed and why

Seven borders asked for training or logging without a single gap. One rest day, a cold or a holiday cost weeks or months of work, and the safest way to the border was to skip rest. They now leave room.

| Border | Before | Now |
| --- | --- | --- |
| Seven Strong (was Seven Straight) | 7 logged days in a row | 7 within any three weeks |
| Locked In | 30 in a row | 30 within any 90 days |
| Hundred Days | 100 in a row | 100 within any 200 days |
| Monday Club (was Never Miss a Monday) | 12 Mondays in a row | 12, up to two missed in any eight |
| Iron Habit | 16 weeks of 4+ days in a row | 16 such weeks, up to two lighter in any eight |
| Iron Legion | 26 weeks of 5+ days in a row | 26 such weeks, up to two lighter in any eight |
| Four Seasons | 12 months of 4+ days in a row | 12 such months, up to two missed in any twelve |

**Everybody keeps what they earned.** Every new rule is wider than the old one, so whoever met the old rule meets the new one. A held border keeps its date and stays worn or pinned. Holders who have not opened their Collection yet get the date of the old rule.

## Before and after

The same person: before, one missed day put them back to 0 of 100.

| Before, 390 x 844 | After, 390 x 844 | After, 360 x 780 | After, 440 x 956 |
| --- | --- | --- | --- |
| <img width="250" alt="Hundred Days at 0 of 100 days, streak ended" src="https://raw.githubusercontent.com/ejbolts/Relay/def791d046ee56720d09c95207e1b51f6e6ec7b7/app-review-2026-12-24/rest-rewards/collection-hundred-days-before-390x844.jpg"> | <img width="250" alt="Hundred Days at 46 of 100 days within any 200 days" src="https://raw.githubusercontent.com/ejbolts/Relay/def791d046ee56720d09c95207e1b51f6e6ec7b7/app-review-2026-12-24/rest-rewards/collection-hundred-days-after-390x844.jpg"> | <img width="250" alt="The same at 360 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/def791d046ee56720d09c95207e1b51f6e6ec7b7/app-review-2026-12-24/rest-rewards/collection-hundred-days-after-360x780.jpg"> | <img width="250" alt="The same at 440 pixels" src="https://raw.githubusercontent.com/ejbolts/Relay/def791d046ee56720d09c95207e1b51f6e6ec7b7/app-review-2026-12-24/rest-rewards/collection-hundred-days-after-440x956.jpg"> |

| Monday Club | Four Seasons, dark |
| --- | --- |
| <img width="250" alt="Monday Club at 2 of 12 Mondays" src="https://raw.githubusercontent.com/ejbolts/Relay/def791d046ee56720d09c95207e1b51f6e6ec7b7/app-review-2026-12-24/rest-rewards/collection-monday-club-after-390x844.jpg"> | <img width="250" alt="Four Seasons at 3 of 12 months" src="https://raw.githubusercontent.com/ejbolts/Relay/def791d046ee56720d09c95207e1b51f6e6ec7b7/app-review-2026-12-24/rest-rewards/collection-four-seasons-after-dark-390x844.jpg"> |

## How it was checked

A mistake here would take away something a person earned, so an independent reviewer tried exactly that:

- **580 difficult accounts** written by the old code and read by the new: exactly on target, one short, New Year, 29 February, imports, late entries; half of them never opened. 772 held borders: none lost, no date moved, none taken off, on the same day and on a first read 400 days later.
- **160 random accounts** by the builder: the same result.
- More training on 50 of them changed nothing held. In 196 deletes the warning named exactly what was lost.
- A second, separately written version of all seven rules agreed in 840 checks.
- The review found numbers split from their units in a friend's Collection ("on 100 / days"). That is fixed there, in the unlock popup and beside a member's picture.

**To try it:** open **Profile > Collection > Consistency** and look at Hundred Days or Monday Club.

## Risks

- Undoing this later would take borders away from people who earned them under the new rules only.
- Dates of one row can be out of order, for example Hundred Days before Locked In: held borders keep their date, and newly earned ones get the date of the new rule.
- The Collection takes about 9 ms longer to work out for a five-year account; looking for new unlocks does not.
- Weigh-ins alone still earn the first three, as before. Whether they should is a question for you; it is in the review's list of decisions.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the names and rules come from the server, so installed apps show them without an update. Worth a look: Four Seasons may say "1 months" there.

Platforms: both (server rule; the web also keeps numbers with their units)

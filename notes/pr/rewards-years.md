**Merge #682 and #686 first.** This branch contains their commits. Planned as {{plan:c6-an-autumn-season-and-seven-levels-for-long-time-members|C6 in the review's change list}}; the whole reward system is described in `docs/reviews/2026-12-24-app-review/REWARDS.md` in #678.

## What changed and why

Someone who trains for years ran out of rewards. In a five-year simulation, one person training three times a week waited 423 days for the next one.

| Continues | New level | For |
| --- | --- | --- |
| Veteran | Old Guard, Epic | 500 workouts |
| | Living Legend, Legendary | 1,000 workouts |
| Million Kilo Club | Moonshot, Epic | 3,000 tonnes, about the weight of a moon rocket |
| | Iron Lady, Legendary | 7,300 tonnes, all the iron in the Eiffel Tower |
| Four Seasons | Eight, Twelve and Twenty Seasons | 24, 36 and 60 months with four or more training days |

- **A break never sets the long seasons back.** They count every such month there ever was, so years of training do not start again because of an operation or a baby.
- **An Autumn border** runs from 1 March to 31 May each year, for 24 training days (about two a week). The first is in 2027. The dates follow the southern year, as Winter's do.
- **The Collection has room for the list.** The details now scroll away with it, on every phone and with large text. Before, a long requirement left little or nothing of the list. The level buttons fit on one row, each at least 44 px.

## Earned borders are kept

No existing requirement changes. Four Seasons becomes the first level of its family; its holders keep it with its date, on their photo if they wear it. People who passed a new level long ago have it with the day they reached it.

160 random accounts and 17 sample accounts were read by the old and the new code: none lost a border or a date.

## Before and after

**Six levels on one row**

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/rewards-years/collection-workouts-before-360x780.png|Before: the workouts border and its levels, 360 x 780}} | {{img:/tmp/relay-review/media/rewards-years/collection-workouts-after-360x780.png|After: the workouts border and its levels, 360 x 780}} |
| {{img:/tmp/relay-review/media/rewards-years/collection-workouts-before-390x844.png|Before: the workouts border and its levels, 390 x 844}} | {{img:/tmp/relay-review/media/rewards-years/collection-workouts-after-390x844.png|After: the workouts border and its levels, 390 x 844}} |
| {{img:/tmp/relay-review/media/rewards-years/collection-workouts-before-440x956.png|Before: the workouts border and its levels, 440 x 956}} | {{img:/tmp/relay-review/media/rewards-years/collection-workouts-after-440x956.png|After: the workouts border and its levels, 440 x 956}} |

**The seasons family, dark mode**

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/rewards-years/collection-seasons-before-dark-390x844.png|Before: the seasons family, dark mode}} | {{img:/tmp/relay-review/media/rewards-years/collection-seasons-after-dark-390x844.png|After: the seasons family, dark mode}} |

**The list after scrolling, on a small phone**

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/rewards-years/collection-scrolled-before-320x568.png|Before: the collection after scrolling, 320 x 568}} | {{img:/tmp/relay-review/media/rewards-years/collection-scrolled-after-320x568.png|After: the collection after scrolling, 320 x 568}} |

**Choosing a border further down**

| Before | After |
| --- | --- |
| {{img:/tmp/relay-review/media/rewards-years/collection-far-choice-before-390x844.png|Before: a border chosen further down the list}} | {{img:/tmp/relay-review/media/rewards-years/collection-far-choice-after-390x844.png|After: a border chosen further down the list}} |

**The new emblems beside existing ones, light and dark**

{{wide:/tmp/relay-review/media/rewards-years/emblems-new-beside-existing-light-dark.png|The new emblems beside existing ones, in light and dark}}

**The popup**

{{img:/tmp/relay-review/media/rewards-years/popup-moonshot-after-390x844.png|The popup for Moonshot}}

## How it was checked

- New tests for each level, the dates, long breaks, the popup, the delete warning and the first Autumn.
- 320 quick double taps in the lists did nothing by accident.
- An independent reviewer ran 400 random histories against rules of their own, and checked that release day brings no flood of popups. They found that a double tap could change the border you wear. That is fixed, and they checked it again.
- Reading the awards of a five-year account takes as long as before (about 0.23 s on the test machine).
- 320 to 1440 px, light and dark, text at 100 to 200%, reduced motion and keyboard.

**To try it:** Profile > Collection, tap the workouts border: six levels in one row. Choose a border further down the list.

## Risks

- The wait still reaches 224 to 264 days once for four of eight simulated people.
- If the server is ever rolled back, the new levels disappear until the next update. They come back with their dates, but somebody who wore one has to put it on again.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the app draws the same art from a shared file, so it needs an app update. Until then a photo with one of the new borders shows without a frame in the app.

Platforms: both (the level row, tile names and scrolling are web only; recorded in mobile/PARITY.md)

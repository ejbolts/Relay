# Weigh-ins no longer hold up everybody else's saves

Pictures for [#725](https://github.com/ejbolts/Relay/pull/725), with its full text.

**Merge #683 first.** This branch contains its commits. No migration. Planned as [D15 in the review's change list](https://github.com/ejbolts/Relay/blob/61955aa2986daf024b76c37d77a2a4b7317a1776/docs/reviews/2026-12-24-app-review/CHANGES.md#d15-a-weigh-in-on-a-training-day-holds-nobody-up).

## What changed and why

A weigh-in changes the body weight your lifts are compared with, so saving one worked out the records of every exercise again. With five years of training that takes almost half a second, and nobody else on the server can save in that time.

A weigh-in only counts from its day until the next one. Now only the exercises trained in those days are worked out again. The same goes for changing and deleting a weigh-in. If you did not train in those days, nothing is worked out. A file with many weigh-ins still works out everything.

**Also fixed:** when two devices saved the first weigh-in of a day at the same moment, or one changed a weigh-in the other had just deleted, the second got an error. And when one added a note while the other changed the weight, the weight sent with the note was dropped without a word. Now the second save waits for the first, and the later one counts as it was sent. Sending the same weigh-in again still changes nothing and does not wait. And a weigh-in deleted on one device in the moment another saves it no longer comes back.

Nothing on screen changes, so there are no pictures.

## Measurements

How long somebody else's save waits while a member with 1,650 workouts weighs in, in milliseconds. Median of 9 rounds, old and new taking turns on the same busy test machine, so trust the ratios more than the numbers. Alone, that save takes 6 ms.

| Weigh-in | Before (#683) | After |
| --- | --- | --- |
| On the last training day | 444 | 87 |
| Deleting it again | 446 | 90 |
| The morning after training | 445 | 5 |
| A year and a half ago | 438 | 142 |
| A month ago, with nearly every exercise trained before the next weigh-in | 343 | 435 |

**Where it gains less:** the last row is no faster, because nearly everything is still worked out. The numbers vary by about 100 ms from run to run, and in another run it was 438 before and 340 after. For a member who wears a border, Relay also checks after every weigh-in and every workout whether the border is still earned. That takes another 200 to 300 ms and did not change: 736 before and 443 after on the last training day, 740 and 199 on the morning after.

## How it was checked

A mistake here would leave a wrong record on somebody's profile, so the short way was compared with working out everything:

- **Generated histories:** 400 weigh-ins on 25 random accounts, each saved a second time on a twin account that always works out everything. Records, borders, badges and their days were the same every time. The weigh-ins were on training days, before the first and after the last workout, twice on a day, changed, deleted and imported. 64 more run with every test run.
- **Sample accounts:** 425 weigh-ins on all 17, no difference.
- **With the new rules for assisted and bodyweight lifts** (#720) merged in: 416 and 425 more weigh-ins, no difference. Both changes can be merged in either order.
- **An independent reviewer** repeated the comparison with 5,674 random weigh-ins of their own, with #720 merged in: no record different, and on 34 accounts no border, badge or date either. A deliberately wrong version was caught in 36 of 81 cases.
- **Another device merging an exercise at that moment:** tested for saving and deleting a weigh-in.
- **Two devices on the same day at once:** first weigh-in, changed weight and deleted weigh-in are each tested. All three tests fail without the fix. With it the wait was measured again in 5 rounds, on a slower moment of the machine: 540 before and 113 after on the last training day, 540 and 7 on the morning after.
- **Deleted on another device right after it was saved** (found by an outside review, and the same in the live app's code): tried in the app with that moment made two seconds long. Before, the app got a server error, sent the weigh-in again, and it could come back. Now it is answered as saved and stays deleted. A save that really fails is still reported, and nothing is stored then.
- Breaking the rule on purpose in ten ways makes a test fail each time.

**To try it:** weigh in on a day you trained, with a much lower weight. That day's lifts can become records and show as before; delete the weigh-in and they are gone again.

## Risks

- A record missed by the short way would stay wrong until that exercise is saved again or everything is worked out again (an import, a unit change, or a release that changes the record rules). Every new server release does that too. The random comparison is there to catch such a mistake first.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app uses the same requests, so its weigh-ins gain without an update.

Platforms: both (server only)

# Weigh-ins no longer download the workouts again

Pictures for [#722](https://github.com/ejbolts/Relay/pull/722), with its full text.

**Merge #690 first.** This branch contains its commits. No migration. Planned as [D14 in the review's change list](https://github.com/ejbolts/Relay/blob/61955aa2986daf024b76c37d77a2a4b7317a1776/docs/reviews/2026-12-24-app-review/CHANGES.md#d14-nothing-unchanged-is-downloaded-again-the-workouts-included).

## What changed and why

#690 lets the phone ask "has this changed?" instead of downloading an answer again. Three reads still came back in full although nothing in them had changed. All three are fixed for the web app:

- **After a weigh-in, the same workouts.** The workout answer also carried a marker that moves with every save. The app now asks for the workouts without it (a new optional parameter, `include_revision=false`).
- **After looking back in the calendar, all the months at once.** From then on every refresh asked for the whole loaded history in one piece. It now asks for the pieces it was loaded in, so months nobody changed are only confirmed. It asks for two pieces at a time, newest first, so that other members are not kept waiting.
- **Your own profile at every opening.** The app now says which copy it has. A friend's profile is still never kept on the device.

Nothing on screen changes, so there are no pictures.

## Measurements

Real server and browser, sample account "heavy", size of the answers in KB compressed with gzip, one run each:

| | With #690 only | With this change |
| --- | --- | --- |
| Opening, nothing changed | 37 | 7 |
| After a weigh-in | 141 | 41 |
| After a weigh-in, having looked back once | 371 | 90 |
| After a weigh-in, having looked back twice | 553 | 97 |

What still comes after a weigh-in did change: the check-ins, Home and your profile, which shows your weight.

**Other members do not wait longer.** Confirming a piece costs the server as much work as sending it. The first version asked for all pieces at once, and after somebody looked back five years another member's Home waited almost 3 seconds. The review found this. Longest wait of another member's Home, median of 5, taken one after the other on a busy test machine:

| Looked back | With #690 only | All pieces at once | Two at a time (this change) |
| --- | --- | --- | --- |
| 5 years (11 pieces) | 0.37 s | 2.9 s | 0.41 to 0.45 s |
| 10 years (21 pieces) | 0.53 s | 5.9 s | 0.53 to 0.58 s |

The refresh itself takes about as long as before: 3.1 instead of 3.0 seconds for five years, 6.1 to 6.5 instead of 5.6 for ten. The reviewer's own runs gave the same picture (0.33 to 0.45 s against 0.36 s for five years).

## How it was checked

- **An edit on another device in an old month still arrives.** With that month open on one phone, a session was renamed, moved into the recent months and deleted from another. Each showed without a reload, the moved one once, after 7 to 24 seconds, about as before. For the rename and the deletion, only the piece with that session was sent again.
- **Older app, new server:** the real 1.4.2 web app gets its marker as before, reloads its workouts after a weigh-in and still opens from the copies on the phone.
- **New app, older server:** works as before, and downloads as much as before.
- **An independent reviewer** compared the app's data with a fresh download after each of 132 random steps from two devices, and moved a session between two pieces during the read 32 times. Old data was never kept as current.
- **In the real app**, after looking back 3½ years and a weigh-in on another device: 8 pieces, never more than two at once, the newest first.
- **When a piece fails,** new tests check that the others are still asked for, so the browser has their answers for the next try, and that the saved list stays whole. A refresh also stops asking when a newer one has begun or the connection is lost.
- Random saves, friendships, days and restarts: what a phone shows with the labels it kept is always what a server that remembers nothing would answer. This test now includes two pieces of workouts.
- **An older answer that comes last** (from an outside review, and the same in the released app): the list of an earlier read could replace the newer one saved on the phone, so without signal a just finished workout was missing. The saved list now goes by when each read asked for its workouts. Six new tests, of which four fail without the change, and 5,200 random orders of late answers: the saved list never went back.
- Twelve related server test files pass, and the web tests for reading, saving offline, opening, profiles and training together. The rest is left to the checks of this pull request.
- Breaking the rules on purpose, two ways on the server and seven in the app, makes tests fail each time.

**To try it:** open Relay, scroll back in Training's calendar, add a weigh-in and look at the network list: the workouts are asked for in two pieces, and neither is downloaded again.

## Risks

- A refresh sends one request for the recent months and one for every six months looked back: about 20 for ten years, two at a time. Almost all are answered "not changed".
- The pieces are read at slightly different moments. A session moved between two of them just then can be missing, or still show its old date, until the next refresh, which follows by itself. In the review this happened in 3 of 8 forced attempts, and the next read was right every time. It never shows twice.
- Home's calendar days still grow with looking back, by about 9 KB for each step.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app's code did not change and it gets the same answers as before. It does not have these savings yet (`mobile/PARITY.md`). To check, add a weigh-in and see that Training and your profile are up to date.

Platforms: web (mobile gap recorded in mobile/PARITY.md)

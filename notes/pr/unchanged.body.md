Can be merged on its own, in any order. Planned as [B6 in the review's change list](https://github.com/ejbolts/Relay/blob/34ec80255e2b57f7bb9076b171136ac2ffc21b12/docs/reviews/2026-12-24-app-review/CHANGES.md#b6-nothing-unchanged-is-downloaded-twice-or-worked-out-twice). Server only; nothing on screen changes.

## What changed and why

Relay labels its answers so a phone can ask "has this changed?". That label followed counters and the date. The first opening of a day, and every one after an update or a restart, therefore downloaded everything again, even when nothing had changed.

- **A fingerprint of the answer itself.** The label now also carries one, tied to the account and the address. The same answer is confirmed instead of sent again.
- **One piece of work for several windows.** Windows that ask for the same thing at the same moment now share it.

## Measurements

Real server, sample account "heavy", 14 reads of an opening, sizes as sent (compressed), one run each:

| Opening | Before | After |
| --- | --- | --- |
| The very first | 14 answers, 245 KB | 14 answers, 245 KB |
| Again, same day | none | none |
| The next day | 14 answers, 245 KB | 4 answers, 73 KB |
| 8 days later | 14 answers, 243 KB | 4 answers, 71 KB |

What still comes on a new day is what the day really changes: Home, friends, cardio and the collection.

| Three windows at once, processor time on the server | Before | After |
| --- | --- | --- |
| Award check | 2,330 ms | 560 ms |
| Personal records | 2,260 ms | 640 ms |
| Summary of earlier history | 4,260 ms | 530 ms |

**What it does not do:** the first opening of a day costs the server as much work as before. It saves the download, not the calculation.

## How it was checked

The danger here is confirming something that has changed or that belongs to somebody else. So:

- An independent reviewer compared 2,919 answers against a server that remembers nothing. Saves, undone edits, units, sharing, blocks, reactions, restarts and the clock moving both ways happened in between. 947 answers were "not changed", and none was wrong.
- 2,283 reads beside 61 saves: none was older than a finished save.
- New tests cover another account's label, signing in as somebody else on the same phone, a password reset, removing and blocking a friend, and random orders of all of it, now also with the date really moving on.
- Breaking the rule on purpose in several places made the tests fail.

**To try it:** open Relay, restart the server, open it again and look at the network list: answers that did not change show 304.

## Risks

- The server remembers labels for the openings of about 90 accounts (0.8 MB). With more in use at once, it works some answers out again, as it did before.
- An app update no longer forces a fresh download. A future build that stores its copies in another form must convert the old ones; that is now in the technical reference.

## Android and iOS

_Suggestion, not tested on Android/iOS:_ the native app already sends these labels, so it should download less too. Open it on two days in a row and check that Home, records and friends are up to date.

Platforms: both (server only)

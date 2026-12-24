# Review of D14 "Nothing unchanged is downloaded again"

`feature/unchanged-never-again`, b57f048e, on top of #690 (15a5d03a).

**Merge after fixes: one small change (S1).**
I could not make the app show old data as current: 132 random steps and 32 moves timed between two pieces, no wrong answer kept as current.
S1: after looking back years, all pieces are asked for at once, and another member's Home waits 2.7 s (5 years) to 6.4 s (10 years) instead of about 0.5 s. Asking two at a time removes that at no cost.
Sizes, mixed versions and slow lines hold up.

## Must-fix

None found.

## Should-fix

**S1. Ask for the pieces two at a time** (`frontend/src/api.ts:609`, `Promise.all`).
Real server, sample-heavy, timing lane, a weigh-in before each read, median of 5; "wait" is the longest wait of another member's `/api/home-layout`:

| | Total | Wait |
| --- | --- | --- |
| 5 years, one answer (#690) | 2.6-2.9 s | 0.35-0.47 s |
| 5 years, 11 pieces at once | 2.7-3.0 s | **2.6-2.8 s** |
| 5 years, 6 at once | 2.9-3.1 s | 1.4-1.5 s |
| 5 years, two at a time | 2.7 s | 0.33-0.45 s |
| 10 years, one answer (#690) | 5.6-6.2 s | 0.55-0.69 s |
| 10 years, 21 pieces at once | 6.6 s | **6.4 s** |

Cause: first-screen reads take turns, two at once, in order of arrival (`backend/app/database.py`), so all pieces stand in line before the other member. Behind Caddy (HTTP/2) the browser sends them all; over HTTP/1.1, six. It only happens after looking back years since opening the app. Ten years is Heavy's five, copied. To repeat: `review-d14/pieces2.py`, `pieces4.py`.

## Optional

- **O1.** The PR says a session moved during the read "can be missing until the next refresh". It can also show its old date until then.
- **O2.** `sharedProfileCache.ts:32` says "nothing is written to the device". True for that cache, but your own profile is now kept elsewhere.

## Tested and fine

- **Random histories**, compared after every step with an uncached download: 12 + 60 steps (sample-regular), 40 (devon) and 20 (casey, with server restarts): 0 faults. Changes from a second device: log, edit, move, delete, heavier sets, weigh-in, rename and merge of exercises, import and undo, photos, backup restore, names, reactions, friends, privacy. Disturbances: reload, browser cache or storage cleared (also during a read), another account on the same phone, second tab. My time limit ended the last two runs.
- **A move exactly between two pieces.** Answer held back: 24 of 24 right on the next read. Question held back, so pieces really differ: 8 rounds, session missing for the moment in 3, never twice, never kept as current, next read right 8 of 8. The same check fails 6 of 6 rounds when I label the copy too late on purpose.
- **In the real app:** a session moved back into the recent months during the read appeared by itself after the next refresh, 8 s later.
- **Answers cut half-way** (6 ways), **full disk, cleared storage:** the saved copy is shown as saved, and the next try is right.
- **Own profile** never falls back to an old copy on a slow server; no friend profile is kept on the device.
- **Sizes, own proxy that really compresses.** Workouts after a weigh-in: 91 -> 0 KB; looked back once 282 -> 0; twice 467 -> 0. Opening: 69 -> 26 KB, of which 17 is the friend list. My totals differ from the PR's (not every read fell in my window), the savings hold.
- **Slow line** (sample-casey, 150 and 300 ms): one or several requests made no visible difference; about 1 KB instead of 292 KB.
- **Old 1.4.2 app on the new server:** reloads its workouts after a weigh-in and opens from its copy. New app on the old server: read in the builder's log, not run by me.
- `test_unchanged_answers.py` passes. No merge conflicts beyond those #690 already has.

## Not tested

Safari, a real clock change, a real update to a new release (reasoning only); the web tests (left to CI).

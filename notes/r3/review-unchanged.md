# Review of B6, `feature/unchanged-stays-on-phone` at 7076c936

**Verdict: merge after fixes.** I found no wrong, stale or foreign answer, and nothing in the code that must change. The stated saving must be corrected before the pull request opens, and one test should be added.

## Findings
1. **Must-fix (pull request text and `unchanged.md`): a new day is not free.** The builder's "0 KB" moved only the cache's own date, not the date the answers use. Real server, whole clock a day later, `sample-heavy`, 14 reads, one run each:

   | next day | base | branch |
   | --- | --- | --- |
   | answers sent | 14 | 4 |
   | compressed | 245 KB | 73 KB |
   | uncompressed | 2,244 KB | 847 KB |

   Home, friends, cardio and the collection change with the date. Say "about 70% less", not "from 1.9 MB to nothing". The release bullet is still true. Script: `newday.py`.
2. **Should-fix: no test has an answer that changes with the day.** `tomorrow()` (`test_unchanged_answers.py:74-80`) patches only `read_cache.date`. With the date taken out of the key, the new-day, friends and seeded tests still passed; only `test_read_cache.py` checks the key's date. My comparison, which moves the whole clock, found 5 wrong "unchanged" with that fault. Move the date in the answering modules too, in at least one seed.
3. **Optional: above about 90 active accounts, settled openings cost more than on base.** Phones keep sending their old label, so the server must remember it. With more labels in use than `MAX_LABELS` (`read_cache.py:136`; an opening uses 14-17), every opening works everything out again (5 of 5 reads in my test with a lowered limit; base: none). A higher limit is cheap.
4. **Optional: a current key wins over a different fingerprint** (`read_cache.py:811`, `:821`). The "not modified" then names the other answer's label, and a cache that adopted it would stay stale. Chromium does not adopt it (tested), and I found no read where this arises. Requiring `known is None or mark == known` closes it.
5. **Optional, docs:** an app update no longer forces a fresh download. The native app stores the workout list expanded (`mobile/src/data/queries.ts:183`); a build that changes that form must now convert old copies.

## Tested and fine
- **Privacy.** Account and address are in the slot, the key and the fingerprint. Permission is checked in the work itself or before it. Exports, videos, photos and admin pages do not use this. A label is an unsalted hash sent only to its owner: no practical risk.
- **Stale data.** Own comparison on sample data: 3-4 accounts, 9-12 phones, 29 addresses, versions 1.4.2 to 1.6.0. Edits and undoing them, units, week start, sex, weigh-ins, sharing, blocks, reactions, comments, live workouts, clock forward and back, restarts, full memory. 139 steps, 2,919 comparisons, 947 "not modified", **0 differences**.
- **Own saves.** Real server, 6 readers beside 61 saves: 2,283 reads, none older than a finished save.
- **Worked out once.** When the first request fails (404, or a process-exit error), the three waiting get their own 200 and nothing stays behind. By reading: no waiting request holds a database lock, and all callers run in threads.
- **Other faults I put in:** query left out of the fingerprint, label dropped for long answers, activity left out of the key: all caught.
- **Memory:** labels and bodies are bounded; the small per-account counters grow with accounts, as before.
- **Older clients and servers, by reading:** labels are opaque to both apps; an older label matches nothing and gets a full answer.

## Simpler version
Sharing one piece of work (`_Work`, `answer`, about 40 lines) helps only simultaneous windows and could go without losing the download saving. I would keep it. The label memory could go once the apps store the label of a "not modified".

## Not tested
Native app, Safari, the builder's timings, a real midnight, an archive or database restore, an actual 1.4.2 build. The builder's two test files ran once with no failure shown.

## Housekeeping
Servers stopped, my copy removed, worktree untouched. My mistake in the shared scratchpad: I overwrote the finished `faster-awards` script `mut.sh` (restored from its transcript) and deleted `mut/`, last used at 03:27 by the back-off reviewer for a copy of `frontend/src`. Scripts: `/tmp/relay-review/review-unchanged/` (need `time-machine` in a `tm` folder beside them).

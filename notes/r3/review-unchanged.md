# Review of B6 (work in progress, not the final report)
Read so far: whole diff, web and native label handling. No way found by reading to get another account's answer.
Candidates to test:
1. read_cache.py `current` line: a current key wins even when the fingerprint sent differs from the known one; the 304 then names the OTHER fingerprint (relabels an old copy in browser caches).
2. Settled opening when > 1536 labels are in use (clients never adopt the newer label): every opening works everything out again; base did not.
3. Random test moves only read_cache.date, not the date the answers use.
Own property test (scratchpad/prop.py: sample data, 29 addresses, 4 accounts, 12 phones, 26 kinds of action, clock moved in whole process): seed 1, 6 steps, no difference; longer runs under way.
CONFIRMED (backend/tests/test_rv.py in my copy, kept in scratchpad):
 A. relabel: same key, two different answers -> 304 to the holder of the old one names the new fingerprint (read_cache.py:822 `known or current`, 810). A browser cache takes that label; next day it is told 304 for old data, permanently. Base sends in full the next day.
 B. more labels in use than MAX_LABELS: every settled opening of the day works everything out again ([5,5,5] of 5), base does 0.
 Own property test seeds 11,12: 37 steps, 729 comparisons, 155 304s, 0 differences.
 C. HEADLINE: builder's "next day 0 KB" moved only read_cache.date, not the date the answers use. Real server, whole clock +1 day (newday.py), sample-heavy: 4 of 14 reads sent again (friends, dashboard, collection, cardio) = 73 KB compressed / 847 KB raw, against 245 KB / 2,244 raw for all 14 (first ever; base next day being measured). +8 days: 4 of 14, 71 KB.
 C cont.: base next day 14 of 14, 245 KB / 2,244 raw -> branch 73 KB / 847 raw = 70% less, not 0. Base also resends 11 of 14 at the second opening (its own award bookkeeping moved the counter); branch 0.
 A demoted: Chromium does NOT take the label of a 304 (relabel.mjs, tested), so A is theory only -> optional hardening.
 Property seed 21: 46 steps, 966 comparisons, 350 304s, 0 differences. Seed 31 (edit/undo, settings, days) running. Mutants running (mut.txt).
 First fails with 404 or SystemExit: waiters all 200, nothing left behind.

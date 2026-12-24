# Review of B8, feature/faster-awards (1abbea77): merge

**Verdict: merge.** I could not make it take a reward away, move a date or hide a warning. Both faults found on the way are fixed. No fix is required.

## Findings
1. **Fixed, checked: a save during the delete check gave a 500.** I re-ran my own script: a save, a delete and a removal of sample data, one after
   each of the 43 reads in turn. The check answered every time. The builder's new test fails when the guard is taken out. The builder found
   a second case, where sample data removed at that moment hid a warning; the flag now comes with the workout, as in the base.
2. **For information: somebody up to half a gram short of 200 or 1,000 tonnes now holds the border.** 4 of my 216 accounts gained it (0.4 g or
   0.002 g short), dated to the right session. It never goes the other way: 0 of 4,000 totals in 12 orders lost it. Order still matters only at
   exactly half a gram short; before, it mattered at 0.001 g short. Three holders whose border was earned but read "199.9" or "999.9" now read
   the full target.
3. **Optional:** a history of more than about 2,400 workouts like heavy's is still loaded twice. The PR text says so.

## What I tested
**Old against new, my own generator** (12 kinds of history; rounds s1-s4 on the fixed commit). Covered: counted and imported lifts on one day,
body weight missing or logged late, assisted and partial reps, warm-ups, failed and planned sets, sets with only weight or only reps, supersets,
custom and merged exercises, sample, future and backdated workouts, cardio only, many workouts at one instant, challenges, kg and lb. Merges
were few (8 in 216 accounts), but a merge rewrites the workouts' exercise, so the history read afterwards is an ordinary one. There is no archived state for exercises.

| 216 accounts | Checked | Unexplained differences |
| --- | --- | --- |
| Collections (from nothing, worn and pinned, after deletes, opened by the new code on rows the old code stored) | 1,480 | 0 |
| Rewards held, each with its date and workout | 34,470 | 0 lost, 0 moved |
| Delete warnings | 3,902 (819 rewards named) | 0 missing |
| Real deletes, with records, worn border and pins after | 832 | 0 |

- 66 different rewards came up. 36 accounts ended on or beside a tonnes target: 15 distances, from 10 g short to 1 kg over, 2 of them exact.
- Every warning matched what the real delete took, in both versions.
- 4 accounts deleted other workouts in the two versions because of finding 2, so I repeated them with the same deletes: no other difference.
- An earlier round of 24 accounts on the first commit was also clean.

**Over HTTP:** wear Deadlift Club V, delete one of two workouts that reach it, then the other. It stays worn after the first and comes off
after the second. Collection, a friend's view and warnings were the same as the base at all ten steps, so keeping heavy's history shows nothing stale.

**Memory** (first commit; 9 accounts of 495 to 1,652 workouts on one worker, two turns): counted 2.03 MB for heavy, Python really held 2.02. All kept
histories together never passed 2.69 of 3 MB. The process grew by 5.9 MB, against 7.5 to 8.6 on the base.

**Tests:** 15 deliberate mistakes, all caught: 13 by the four changed files, 2 (imported body weight) by `test_profile_borders.py`. The training
block, personal record, cardio record and delete warning tests showed no failure on the fixed code. The full suites are left to CI.

**Rules:** no requirement got harder, so the holder rule is met; no API change; release note in both places; no PARITY line needed.
**Code:** easier to follow. Four parallel lists became `lifted` and `lifts`, and the lifting query has its own function.

**Screen:** a failed check at 360x780 says "Could not check which awards you would lose" with Retry check, and works on retry. I did not
repeat the builder's screenshots at every size: nothing on the screen changed.

## For the pull request
Server time (cpu ms, old and new taking turns, median of 9, busy machine, fixed commit; all 30 rounds gave the same answers):

| sample-heavy | Before | After |
| --- | --- | --- |
| Unlock check | 400 (340-530) | 290 (250-480) |
| Then the collection | 500 (320-720) | 40 (30-40) |
| Delete warning | 1,340 (980-1,690) | 800 (610-950) |

- Say: collection about 12 times less server work, delete warning about 40% less, unlock check roughly a quarter less but noisy. Regular and
  edge accounts: no change anybody would notice.
- Use the builder's 320 accounts and these 216 as two separate checks. The builder's ran on the first commit, mine on the final one.
- Pictures: one before/after pair of the collection and one of the delete warning, captioned "looks the same, arrives sooner".

Files: `/tmp/relay-review/rev-faster-awards/` (`gen.py`, `dump.py`, `classify.py`, `race2.py`, `mutate.py`, `fresh.py`, `overhttp4.log`).

# Review of B8, feature/faster-awards (46457f81): UNFINISHED, paused for the usage limit

**Leaning: merge after one small fix.** Nothing so far takes a reward away. The large old/new comparison has only finished for 24 of
240 accounts, so this is not a verdict yet.

## Findings
1. **Should-fix: the delete warning can now fail with a 500.** `border_impact.py:104` calls `replay_workouts`, which reads workouts, then
   movements. A save with the same exercise that lands between those reads gives `KeyError` at `training_metrics.py:695`. `race.py`
   puts a save after each read in turn: base never fails (46 reads), the branch fails at read 27 of 44. The window is tiny and it fails safe
   (I faked a 500 at 360x780: "Could not check which awards you would lose", Retry check, then Confirm delete). Fix: skip a workout the first read
   missed, as the summary reader beside it already does ("A save may land between these reads"), plus a test. The same weakness is
   already in the base for block and fresh-start records (`tracker.py:2726`), and the fix covers both.
2. **Optional: the reason given for rounding is too strong.** The old check already allows 0.001 g, and the noise I measured was at
   most 0.0000007 g, so order could not take a border from somebody exactly on a target before either. Say "keeps the total stable".
   Rounding can grant a border up to half a gram early, so at most one session early.

## Done
- **My own generator** (`gen.py`, `dump.py`, `diff.py`, `round.sh`; 12 kinds of history). Round r0, 24 accounts: 578 warnings, 153 warned
  rewards, 92 real deletes, about 423,000 values. No difference except tonnes, by less than half a gram. Same result when the new code opened
  rows stored by the old code. Every warning matched what the delete really took, in both versions. r0 only had offsets of exactly 0.
- **Rounding alone** (`sums.py`, 4,000 totals around 200 and 1,000 t, kg, lb and gram weights, 12 orders each): 0 holders lost.
  919 were held only by the new code, all short by half a gram or less. Order still matters only at exactly half a gram short (166 cases);
  in the old code it mattered at 0.001 g short (165).
- **Memory** (`mem.py`, 9 accounts of 495 to 1,652 workouts, two turns): counted 2.03 MB, Python really held 2.02; never above 2.69 MB in all.
  Process memory grew 5.9 MB on the branch, 7.5 to 8.6 on the base. The cache does not outgrow its limit.
- **Over HTTP, taking turns** (busy machine, server cpu ms, median of 4). Heavy: unlocks 629 -> 372, then collection 604 -> 50, delete warning
  1,707 -> 1,062. Regular and edge: no loss. All 15 rounds gave the same answers.
- **Freshness** (`fresh.py`): save, second workout the same day, delete one, delete both. Collection, a friend's view and warnings were the
  same as the base at every step. Its worn-border step sent a wrong field; see the log below for the corrected run.
- **Tests:** the 4 changed test files pass (37). Breaking the warm-up, failed or planned filter is caught each time.
- **Code:** easier to follow (four parallel lists became `lifted` and `lifts`). No requirement got harder; release notes are in place.
- There is no archived state for exercises in this app, so that case does not exist.

## Not finished
- Rounds s1-s4 (216 accounts): totals just around each target through the real code, more merges, cardio, body weight, same instant.
  The accounts are made (`s*/gen/r.db*`); run `./round.sh s1` to `s4` one or two at a time.
- 11 deliberate mistakes in `mutate.py`, among them no rounding, old size count, sample workouts, imported body weight.
- The worn border over HTTP, if the log below does not show it. The review's look at 390x844 and 440x956 (I only saw the builder's sheet).

## For the pull request, so far
Use the builder's ratios, or mine above, and call them server time on a busy machine. Pictures: one pair of the collection and one of the delete
warning, captioned "nothing looks different". My figures do not replace the 320-account table until s1-s4 are done.

Files: `/tmp/relay-review/rev-faster-awards/`.

## Logs at the pause
```
Terminated

[exited with code 143]
s1: accounts 60 merges 3
s2: accounts 60 merges 3
s3: accounts 60 merges 1
s4: accounts 36 merges 1
## warm-ups count | FAILED test_border_history_queries.py::test_awards_match_a_history_read_set_by_set[0] ; 1 failed, 2 passed, 1 warning in 53.32s | exit 1
## failed count | FAILED test_border_history_queries.py::test_awards_match_a_history_read_set_by_set[0] ; 1 failed, 2 passed, 1 warning in 43.30s | exit 1
## planned count | FAILED test_border_history_queries.py::test_awards_match_a_history_read_set_by_set[0] ; 1 failed, 2 passed, 1 warning in 50.88s | exit 1
```

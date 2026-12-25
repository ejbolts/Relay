# Recheck of #711 (3859843b) and #725 (79bf82b4), independent
Done / left / next at the top.
- 09:12 read cases 1 and 6, both diffs, #718's code. Worktrees rc711-new/old/718/pv, rc725-new/old.
- 09:17 New tests on old code: #711 5 of the new 13 (run here) + 3 with #718 fail; #725 2 of 4 fail (delete-after-commit both ways), the other two pass before too (as intended: guard).
- 725: my scenario (70 answers, 9 days, goals, sample row, records) old == new byte for byte apart from ids. Real FOREIGN KEY failure at COMMIT: 500, nothing stored. Locked database: 500, nothing stored. 5 devices hammering: no 5xx, no wrong answer. Changed right after commit: answers the value it saved (73), before unknown.
- Own tests/scripts: /tmp/claude-0/s/417721185367/scratchpad/rc7 (test_rc_oracle.py, test_rc_weigh.py, run3.sh)
- 09:22 #725: a REAL failure at COMMIT (the log file can't grow, "disk I/O error"): 500, nothing stored, the next save works (old and new alike). Review's own test (725.patch) passes with the fix.
  Pre-existing, not from this change, same on ff3ab8a0: when COMMIT fails and SQLite keeps the transaction open (only a deferred foreign key, which the app doesn't use), the pool hands the connection out again with the open
  transaction, and the retry was answered 200 with nothing stored. Script test_rc_weigh.py -k really.
- #711 oracle: reviewed head 13 of 15 random seeds fail; with the fix 38 of 38 valid seeds pass so far (2 failed because my durations were over 24 h). No conflict with 67 refs (0 before, 0 after) for both.
- 09:27 #711 more: full payload as 1.4.2/native send it, resumed draft, timing on 1,652 workouts (12 rounds each: cardio edit 116 old / 107 new ms, lift edit 221 / 238; with #718 113 / 108 and 256 / 221), SQL statements 54/54, 46/47, 40/40: no slowdown.
  Two side effects of "the other sets keep theirs", only for a client that leaves the numbers out on SOME sets of one exercise (no released app does): (a) sets are matched by place, so if that save also moved or removed a set,
  a number lands on the wrong set (stored 600 s/400 kcal, 1200 s/200 kcal; sent 1200 s without numbers, 600 s emptied -> 1200 s has 400 kcal; before: none). (b) the same save sent again after a lost answer gets 409 (before 200).
  Script test_rc_more.py (test_moved_sets, test_lost_answer).
- 09:31 #725 in the app at 390x844, commit moment made 4 s long, second client deletes: with the fix one POST 200, check-in stays deleted, queue empty, also after a reload. GitHub checks green on both heads. ruff clean.
- 09:39 #711 oracle results: branch alone 150 random workouts, 511 saves, all as expected; with #718 301 workouts, 1,054 saves, kcal/bpm always as expected (2 differences in watts/climb only, being checked: likely an exercise removed and the same one added in one save).
- #725 in the app, before: POST 500 seen; the check-in came back or not depending on whether the app's own refresh came first (in my run it did not come back). After: one 200, stored nothing extra. SEEN: with the fix the phone that saved goes on showing "✓ 73.3 kg"
  and "Update" for the deleted check-in (still 25 s later); a reload puts it right. Server right, screen of that one phone late. Optional. Picture: scratchpad rc7/b.png.
- 09:42 the 2 oracle differences are #718's pairing (one of two entries removed and a new one of that exercise added in one save: watts/climb go to the new one), not #711. Preview: save undone and done again by the award check (forced): right.
  Waiting: branch 1000-1150, preview 2000-2150, reviewed head 0-40, #718's own tests.
- 09:49 Oracle totals (kcal/bpm): reviewed head 26 of 35 random workouts wrong; with the fix 0 wrong in 150 (branch alone), 300 (with #718), 26 (preview copy with both new heads; stopped by the time limit before 150).
  Other tests: branch 79 pass 5 skipped (exercise twice), preview copy 57 pass. The FK-commit tests of mine fail before and after alike (the pre-existing pool point above).
VERDICT: #711 fixed, nothing required. #725 fixed, nothing required. Optional points above.
- 09:50 with #718: 122 tests pass, none skipped. Own worktrees and servers removed.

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

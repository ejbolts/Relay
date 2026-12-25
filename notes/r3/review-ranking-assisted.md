# Review of E4 `feature/ranking-assisted-lifts` at ebad63c9 (own work, in progress)

- SHOULD-FIX: 0 kg of help. Log 20x8, then 10x12 + 0x5. On ONE page (exercise): ranking "You, No help, 5 reps, 1st"; tile "Least help 20 kg x 8, 1 Nov" (not even
  the 10 kg: the whole session is skipped); Top set chart drops the day; while Load/bodyweight says 1.00x BW, Est. 1RM 103.2, Sessions "0 kg x 5" and All time PR.
  Cause progressChart.ts:33 and :50 (`value <= 0` / `> 0`). 0 = no help is right (records: recordRuleCases "no help at all counts as the whole body").
  Set row starts EMPTY (null, never ranked), so in the app a 0 is only typed on purpose.
- Fine: 2,053 answers over 703 random sets (0, empty, warm-up, drop, failed, >30, sample, future): my own brute-force best = the branch's, 1,186 places; for lifts
  that are not assisted 1,738 rankings and 52,045 bests are the same as the parent's.
- Import path for an accidental 0: a Strong file with weight 0.0 for "Assisted Pull-up" becomes 0 kg, and that friend leads with "No help". Records treat it the same; 0 and "not entered" can't be told apart there. Optional: note it.
- Fine (real server): name case, own equipment differing (Barbell = lifted, ranks above help, both viewers agree), renamed there and back, merged, warm-up, failed, drop, 31 reps, tomorrow, negative (refused 422), empty.
- Fine (screens, kg 320-440, lb + dark, 200 %): one decimal more makes a name 10 px narrower than on the parent (83 -> 73 px at 320); nothing else wraps that didn't. 200 % text overlaps on both, no worse.
- SHOULD-FIX: `test_equal_help_is_decided_by_reps_then_by_who_was_first` doesn't test pounds: with `-typed_weight(weight)` -> `-weight` in lift_rank all 17 tests stay green (the imported 19.958 is both less and earlier). Give `client` day 2026-01-01 and expect it before `other_client`. 20 other parts taken out: all red.
- Fine: old web + new server and new web + old server in a browser: no crash, no console error; the old one shows 0 kg / 6.3 / 63.5 upward under "All-time est. 1RM", its head to head as before.
- Same place, second difference: 20x12 on 2 Jan, 20x8 on 3 Jan -> tile "Least help 20 kg x 8" (latest of equal help, progressChart.ts:35), ranking "20 kg help, 12 reps". The docstring "as the exercise's own page has it" isn't true yet.
  Tried a 4-line fix in personalBestProgressPoint (for `lowest`: accept 0 when `relative_strength != null`, which null help never has; on equal help more reps): tile gives 0 x 5 and 20 x 12, 15 closest tests stay green. The Top set chart (progressPointsForChart) needs the same for 0.

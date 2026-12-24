# D6 Cleared cardio numbers stay cleared (feature/cleared-cardio-stays)

**PAUSED 24 Dec 12:15 UTC (usage limit). NOT ready for review.**
- Done and pushed as WIP: `tracker.py` (a number the workout's finished sets showed and the save sends empty is cleared on the session), `derived_data.py`
  (clears numbers left behind before the update), `backend/tests/test_cleared_cardio.py`. Those tests with cardio_energy, derived_data, cardio_csv and
  cardio_estimates: exit 0.
- **Solve first, it could lose real data:** the clean-up in `derived_data.py` spares imported sessions by their import record (`import_batches`). That table
  is not in an account backup, so check what a restore, an undone import or a deleted record does to an imported session total. If it can't be made
  certain, drop the clean-up and keep only the fix (a leftover can be cleared on the Cardio tab and then stays cleared; there is a test for that).
- Left: show the new tests fail on develop's `tracker.py`; cardio_zones and performance_optimizations tests; same fallback elsewhere; release bullet
  (free spot with `/tmp/relay-review/restore-privacy/mt.sh cleared-cardio-stays`); reference text; reword the WIP in a follow-up commit message; PR text here.

Cause: `sync_workout_cardio_sessions` falls back to the session's old calories and heart rate when no finished set has one. Imported session totals need that
fallback, so it stays for numbers the workout never showed, and for apps that leave the fields out.

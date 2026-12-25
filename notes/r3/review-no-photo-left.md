# Review E3 "Deleting an account leaves no photo behind" (31b73c0c), in progress
- Locks measured warm: account deletion of sample-heavy holds the write lock 0.39-0.73 s here, 0.39-0.46 s on #714 = same within noise (machine loaded); first delete of a fresh process +0.25 s. Sample data (4 workouts) same. Artificial 1,650 sample workouts: 1.1 s -> 14 s (only possible with hand-made data).
- No nested BEGIN found: only one caller of delete_account, auth note commits first.

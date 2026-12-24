# D16. A new release starts without rebuilding everything

Branch `feature/keep-records-at-release`, worktree `/home/user/wt/keep-records`, on #720 (`feature/records-assisted-bodyweight` 7c331bc5) + `feature/quick-weigh-in` 3c8b82ce (itself on #683). No migration, no PR opened. PR text: `/tmp/relay-review/pr/keep-records.md`.

**Done:** everything: code, tests, docs, timing, PR text, border question answered (left as is, see PR text). Pushed at a5b8b0e5. **Left:** nothing from the builder; a review.

## What changed
- New `backend/app/rule_fingerprint.py`: from `derived_data.rebuild_derived_data` it follows every name through the app's own imports to functions, classes and constants. No code had to move out of `tracker.py`.
- `backend/app/derived_data.py`: the stored value is now that digest instead of all files + migration version. The first-start step of #720 (`record_rule_since`) is untouched.
- Tests: new `test_rule_fingerprint.py`; `test_derived_data.py` adapted: `test_migration_version_reads_the_alembic_revision` is gone with the function it tested, and the migration half of the rebuild test is replaced by the migration test in the new file.

## For the reviewer to attack
- Can a rule change without the digest moving? Weak points: names reached only through an attribute of an object from another module, top-level `if`/`try` blocks, event listeners (counted as text, but what they call is not followed).
- Migrations count when their text contains a table name in use, so more than needed.
- Every release used to repair wrong records; most of that is lost. The PR text of D15 still names "a new release" as a repair and needs a change once this merges.

## Known limits
- 6 of the 9 updates 1.0.0 to 1.4.2 would still rebuild; of 53 merges into develop that changed the server, 10 (before: all).
- Reading the code costs 0.1 to 0.2 s at every start.
- Measured at a load average of about 60, so the ratios count more than the numbers.

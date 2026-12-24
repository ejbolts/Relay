# Review of D16 keep-records (839dc7cd), independent reviewer
Status: in progress. Findings as found.
- Reading the code: 11 modules reached; 0.14 s CPU per start in my own run.
- Mutations (own, 25): noticed: constant elsewhere, keyword default, literal d.update, method of a class elsewhere, pydantic field, column default, order_by, function as value, from . import module, get_settings default, listener text, model property.
  MISSED by the digest: d.update(EXTRA) at top level, JSON file, decorator registry, module in a PACKAGE (app/x/y.py), absolute import (from app.x), helper of a listener, listener in unreached module, try/except import, globals() lookup, fix in after-save path, seed list.
- Rollback: v1.4.2 has no derived_data.py; rebuilds with old rule each start and never touches the fingerprint. Up again -> digest equal -> old-rule records stay.
- Trace test (test_a_rebuild_calls_nothing...) run against mutated copies: catches decorator registry, absolute import of functions, listener helper. Does NOT catch: module in a package (path.parent == APP_DIR ignores subfolders; 11 = cardio_estimates moved to app/cardio_rules/estimates.py, every test passes and later rule changes there are missed), JSON file.
- History 1.0.0..1.4.2 re-computed by me: skip = 1.2.0, 1.3.1, 1.4.2 only; matches the PR text.
- Fix tried and works: in follow_import, `else: raise LookupError(...)` for a relative import it cannot find; present code still follows, the package case then fails at import (= in every test).
- Fixes to save paths (refresh_personal_records, refresh_records_after_weigh_in) do not rebuild -> such a bug-fix release would not heal members. Needs a hand lever in code (REPAIR_ROUND constant).
- PR table row 2 is mislabelled: t1.log `first` = the one-time first start with #720's rule (awards recorded + rebuild), measured once, not "record rules changed" in 3 rounds. A later rules-changed start is about 4.1-4.3 s both ways (own: first 5.8 s, later rebuild 5.1 s, kept 0.5-0.8 s).
- Plain 1.4.2 rollback fails on migration 0075 (alembic cannot locate it); after `alembic downgrade 0074` 1.4.2 runs, and going up again keeps its records.
- Rollback proven on the 17 sample accounts (one lift renamed "Assisted ..."): new rule 3153 records; alembic downgrade + v1.4.2 -> 3198; back on D16 "kept", still 3198 (old rule). The by-hand step is in TECHNICAL-REFERENCE (from #720), not in the PR risks. Before D16 a newer build would have repaired it.
- Killed mid-rebuild: nothing stored, next start redoes it. Two starts at once: both rebuild, both succeed, same records.
- Unreadable source / unfollowable: import error, server does not start (loud). Fine for the git-checkout deployment.
- Related tests: 28 pass.
- VERDICT: not worth it now. Correct for ordinary edits, but saves ~4 s in 3 of 9 releases, adds 162 lines + 0.14-0.2 s each start and loses self-repair just when three partial refresh paths ship. If wanted anyway: LookupError in follow_import, REPAIR_ROUND lever, PR text row 2.
Status: finished.

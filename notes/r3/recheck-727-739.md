# Recheck of #727 (2edf3011) and #739 (7ee8ee2d), round 4 cases 7 and 8
Started 09:14 UTC. Own worktrees /home/user/wt/rc7-* (detached), files in /tmp/relay-review/recheck-727-739/.
- 09:17 Review's own tests: 727.patch and 739.patch applied to the OLD test files (60afce37, 8ab21bc3) on the new code: both review tests pass. All old #727 tests pass. Three old #739 tests fail
  on the new code (cardio/custom day with a plan without that type; mixed day with a plan without it; late workout with last_workout_date today and no workout in the list): fixtures the server cannot
  produce or an outcome the server contradicts; the builder rewrote them. Judged below.
- 09:22 Read: merge (`exercise_merge.py:92`) updates `workout_movements.exercise_id` in place, ids stay, workout revision stays; PUT (`tracker.py replace_workout_contents`) clears and recreates every entry (new uuid) and advances the
  revision by exactly 1; the cardio page's metric edit keeps ids and advances the revision by 1 for set figures only. #718: a merge joins repeated STRENGTH entries (one id goes, order_index of the rest changes, no revision change): matching by id copes, matching by place would not.
- Generators (own): gen/test_zz_gen727.py + check727.ts, gen/test_zz_gen739.py + check739.ts: real endpoints through TestClient, JSON answers fed to the real client functions (old and new side by side).
- 09:24 #739 breadth, own generator (gen/fast739.py uses the server's follow_progress; fast739.ts the real upNextDone), 60,000 cases, list loaded as the app does: "done" while the server names the day again: 0 (old rule: 4,127 of the
  first 20,000). "To do" though the server moves on: 605, all because a workout of ANOTHER type moved the split. Same in UTC, Santiago, Kiritimati, Kolkata.
- FOUND (rare): a saved workout resumed and finished again offline is counted twice (`upNextDone.ts:57`: its preview has no client_session_id, pendingWorkoutPreview.ts:101, so `once` holds it under its id AND, from recent_workouts, under its session id).
  132 false "done" of ~16,000 cases with a resumed workout in random data, 7 of 40,000 with everything in natural order (needs a skip plus the other half of a mixed day, next day with the same type).
- FOUND (text): "one added to a day before your last workout [doesn't] mark the day as done" (pr/home-moves-on.md) is no longer always true: 455 of 20,000 cases say done by a workout older than the last counted one, and the server agrees.

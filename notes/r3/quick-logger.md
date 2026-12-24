> **Safe stop, 22:20 UTC. B2 is started, not finished and not measured.** Worktree `/home/user/wt/quick-logger`, branch `feature/quicker-live-workout`, on #695 (3dd8d9e9).
> **Done (code):** `activeWorkoutSync.ts` holds only `conflict`; `useLiveMuscleSets.ts` keeps its draft unless name, day, type or counted sets change (the stale colour is covered);
> `workoutDraft.ts` remembers the parsed draft (frozen); `CachedTabPanel.tsx`: Home behind the workout no longer measures (one line, so `WorkoutReactionControl` and `motionHooks` stay untouched);
> `:has()` removed from two header rules, two pager rules and the tour rule (class from `useAppGuideOpen.ts`, same weight as before). `WorkoutLoggerScreen.tsx` is not touched.
> **Checked:** `liveWorkoutRedraws.test.tsx` 5 of 5; `workoutDraft`, `activeWorkoutSyncPoll`, `CachedTabPanel` tests pass. The typecheck passes. Pushed as 84cec05a, marked unfinished.
> **Left:** lint; `AppWorkoutRecovery` and the other tests that read drafts (the draft is frozen now); merge check with all branches; Home in 8 layouts old against new; tour and paged notifications by eye;
> two phones changing the type; build both; measure; docs, release bullet (B2 slot in ANCHORS.md), PARITY line, PR text.
> **Know:** #692 adds one more `:has(> .pulse-card-header)` rule in `homeLayout.css`; measure joined with it, or drop its `:has()` too.
> **Next command:** `nohup bash /tmp/relay-review/quick-logger/builds.sh &` (old: `/home/user/wt/quick-logger-base`, new: the worktree), serve them on 8357 and 8358, then
> `python3 /home/user/Relay/measure/server/lock.py node /tmp/relay-review/quick-logger/live8.mjs 8357,8358 sample-heavy 9 4` (8 exercises, by turns; written, never run).

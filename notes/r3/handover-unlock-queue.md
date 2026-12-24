DONE on 24 December: finished at commit 98bc98d1, see unlock-queue.md.

# Handover: unlock-queue (C3), after review. Branch `feature/keep-unlocked-rewards`, WIP commit d71e1ff0 on top of 2bb41845. Not pushed.
1. MYTHIC label: NOT done. Plan: lighter red (try #f47a7a) and a dark backing on `.unlock-spotlight .border-rarity`; likely also a soft dark backing behind `.unlock-grade-5 .unlock-copy`, as I expect the other text to fall under 4.5 too (estimate, not measured). Measure from pixels every 0.5 s over 36 s at 320/390/1440, light and dark, all grades.
2. Collection over another screen: code written (effect on `tab` in App.tsx) with a test in AppRewards.test.tsx (must stay first in its file). NOT run.
3. ANSWER_KEPT_MS: removed, test replaced. NOT run.
4. Account in "seen": optional `account` on the server; a mismatch answers 409 `unlocks_account_mismatch` and saves nothing (as tips do), so the phone keeps its list. readLastUser guard gone. Backend test written; ruff passed, pytest stopped after 2 passes.
5. Five untested lines: tests written for `!unlockSpotlightOpen`, `initialBorder`, `notedBefore`, `keepalive`. NOT run. `rewardsRevision` still in and untested: decide.
6. withRest re-check removed; `click` added to useAppInUse, with a test. NOT run.
7. 1440 px blobs: NOT done. Plan: blobs nearer the centre and wider, light centred on the border (about 42% down on wide screens). Harness: /tmp/relay-review/unlock-queue/{gen.py,aurora.html,aurora.mjs}.
Next: `slow.sh with` measures rewardsRevision on a slow line. It uses frontend/dist, still the build of 2bb41845, so run it BEFORE building; then delete the line, build, run `slow.sh without`. No numbers exist yet. If it gains little, leave it deleted, with its state in App.tsx.
Then: tsc, eslint, prettier, tests (`--testTimeout=60000` on a busy machine), pytest tests/test_profile_unlocks.py, mobile typecheck, build, CSS (1, 7), retake `rewards-mythic-after` and `rewards-closed-early-after` + `rewards-opened-collection-after` (media.mjs 8274 after), GIF (record.mjs, at most 4 MB, no bands), merge-check.sh.
Docs to fix: TECHNICAL-REFERENCE still says an answer older than a minute is asked for again; it lacks the `account` field. /tmp/relay-review/r3/unlock-queue.md and its PR text still describe 2bb41845 (says no server change).
Distrust: everything marked NOT run, including type errors (tsc not run since the edits); "Done to reward" times are single runs on a loaded machine; fps not re-measured since the review.

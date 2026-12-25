# Review: feature/live-workout-after-undo 26b0a791 (base f6bcfb39)
## What it should do / how it could go wrong (written before the builder's notes)
- missing exercise found or made again; every set stays under it; one exercise per name; no request when nothing is missing.
- risks: create sent under another account after sign-out; saved copy taken for the server; alias names (server maps names); retry without `online` event; two tabs; second tab's logger writes old id back; text of offline state; finished queue id/idempotency.
## Findings
(in progress) Browser runs OK: two missing + superset + drop/partial/rest/notes/cardio, photo pins, upper/lower case, same name other kind (must choose), refused create, lost answer, reload in the middle: sets kept, 1 exercise each.
1. (medium) WorkoutRecovery.tsx:113 listens only to `online`. A failed read while the phone still says it is online (weak signal, server restart): screen promises "Once the connection is back, Relay looks for its exercises again", but 36 s after the server was reachable again nothing happened (no request at all). Try again works. rv/c.mjs silent.
0. (must fix, rare) missingExercises.ts:138 catch goes on after "The signed-in account changed.": list() and the next create() then run as the new account. Two missing exercises, first create still waiting, second tab signs out and in as another account: exercise "Mine2" of account 1 is made in account 2 (201). Shown in the running app: rv/d.mjs -> "0 1". Also useFinishedWorkoutQueue: `stopped` is not looked at between requests.
Mutations: logger field out -> red, queue out -> red (more running). Pictures old-after, nosignal-after fit their captions.
2. (medium/small) useFinishedWorkoutQueue.ts:63-66: connection drops between the 422 and the exercise list -> finished workout is held as refused with "Exercise 84f5...-... was not found."; online/focus do not try again (rv/e2.mjs). Reload or Review workout helps.
3. (small) same name, other kind: "can't be found any more" + "An exercise with that name already exists." together.
Mutations: 7 of 7 red. Old app + new app on the same live workout: no write loop, no conflict (rv/f.mjs).
Text: "Exercises can't be deleted in any other way" does not hold: restoring a backup replaces the exercises (account_archive.py restored_tables, by reading). "goes back by itself once connected" only with the phone's online event.
Also run fine: hidden (used, not doubled), merged (id leads to target, no request), exercise made a moment ago on another device incl. an old first list (no create), choose for two unknown, finished workout with two missing + photo pin (saved once, all sets).
VERDICT: merge after fixes 0-2 (small). Scripts: /tmp/relay-review/live-after-undo/review (PORT, default 8441).

# live-after-undo: a stuck live workout opens again
Branch feature/live-workout-after-undo, head 26b0a791, parent #707 (f6bcfb39). Pushed, no pull request.
Next step: a review, then open the pull request (text: /tmp/relay-review/pr/live-after-undo.md, pictures in media/live-after-undo).
## Fault, shown on #707's app
- Live workout begun without signal, import undone elsewhere, signal back: Workout recovery with only Retry loading exercises.
- Finished without signal: POST /api/workouts answers 422 "Exercise <id> was not found.", card on Home, Review workout leads to the same dead end.
- Merge is fine (merged_from_ids, resolve_exercise_id). There is no delete of a single exercise. Undo keeps what the server's live draft holds.
## What changed (web only)
- workoutDraft.ts: optional movement.exercise (StoredExercise). Written by WorkoutLoggerScreen. Used only if its id is the movement's exerciseId.
- missingExercises.ts: pure rule (find by name and kind, else make, 409 or lost answer: look again; swap ids in draft and waiting save).
- WorkoutRecovery.tsx (own lazy file): runs it, then Choose an exercise / Try again / Discard workout. App.tsx only picks it; the "not loaded" screen is untouched.
- useFinishedWorkoutQueue.ts: once per workout refused with 422. api.ts: listServerExercises (never the saved copy, 15 s limit).
- release line after "Imports", technical reference, PARITY gap.
## Server
- Draft top level is strict (extra=forbid), a movement is not: the field is stored and merged. Checked with four PUTs: new app, older app without it, stale base, new app again: no conflict. Three creates at once: 201 409 409.
## Checks
- 542 closest web tests, 11 native loggerState tests, tsc web and mobile, eslint, prettier, build: exit 0. The 7 app tests fail on #707's App/queue/logger; 5 mutations of the rule turn tests red. The draft test (field never refuses a draft) is a guard and passes without the change.
- 75 open branches, feature/save-shows-at-once and develop merge without conflict. Merged by hand with #749's branch: tsc 0, 348 tests.
- Walks: /tmp/relay-review/live-after-undo/walk.mjs <port> <tag> <size> [two|finish|nosignal|old|olddiscard]; api.mjs for the server.
## Attack this
- The 422 path reads the exercise list once for any refused workout. Same name but other kind: not taken, member chooses. Replacement already in the workout: member chooses.
- Two devices (not two tabs) both on the recovery screen at once: reasoned, not run.
## Not checked
- Real phones, the native app's screen, a storage-full device, screen readers.

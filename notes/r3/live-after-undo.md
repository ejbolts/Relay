# live-after-undo (branch feature/live-workout-after-undo, parent #707 f6bcfb39)
Next step: rest of the pictures (walk.mjs in /tmp/relay-review/live-after-undo), conflict check, PR text. Notes, parity and reference are pushed.
## Checked in the code
- No delete of one exercise exists: only merge (old id lives on in merged_from_ids), hide, import undo. So only undo (and a restore/account wipe) removes ids.
- Finished workout with unknown exercise: POST /api/workouts answers 422 "Exercise <id> was not found." -> queue card with that text, Review -> same dead end.
- Live draft on server: top level strict (extra=forbid), but a movement ignores and keeps unknown fields (raw dict is stored/merged). So optional field ON THE MOVEMENT is fine, no server change.
- POST /api/exercises refuses a taken name (409) + unique constraint: making again is safe against doubles by name.
## Design
- movement.exercise = {id,name,category,kind,muscle_group,equipment,muscle_set_credits}; used only if id === exerciseId (old apps may swap id and keep the rest).
- findOrMakeExercises(movements,{list,create}): fresh server list -> same name+kind, else create, 409/lost answer -> list again.
- WorkoutRecovery (own lazy file): tries by itself, then Choose an exercise / Discard workout. Finished queue: on 422 once per workout the same function, then send again.

"""Break the narrow path on purpose, one way at a time, and see which tests notice."""
import subprocess, sys
from pathlib import Path
ROOT = Path("/home/user/wt/narrow-records")
T, M = ROOT / "backend/app/tracker.py", ROOT / "backend/app/training_metrics.py"
MUTANTS = {
    "one exercise dropped from every narrow replay": (M, "    wanted = [] if exercise_ids is None else", "    if exercise_ids:\n        exercise_ids = sorted(exercise_ids)[1:]\n    wanted = [] if exercise_ids is None else"),
    "first workout dropped from every narrow replay": (M, "    return list(workouts.values())\n\n\ndef rebuild_personal_records", "    return list(workouts.values())[0 if exercise_ids is None else 1 :]\n\n\ndef rebuild_personal_records"),
    "cardio save rebuilds nothing": (T, "rebuild_personal_records(db, user.id, {exercise.id})", "rebuild_personal_records(db, user.id, set())"),
    "cardio figures rebuild nothing": (T, "rebuild_personal_records(db, user.id, {changed_exercise_id})", "rebuild_personal_records(db, user.id, set())"),
    "machine merge rebuilds nothing": (T, "rebuild_personal_records(db, user.id, {exercise_id})", "rebuild_personal_records(db, user.id, set())"),
    "machine delete rebuilds nothing": (T, "rebuild_personal_records(db, user.id, {photo.exercise_id})", "rebuild_personal_records(db, user.id, set())"),
    "unused reference machine delete skipped, as on develop": (T, "normalised = photo.exercise_id in", "normalised = bool(reference) and photo.exercise_id in"),
    "one workout's read drops one of its exercises": (T, "            for workout in replay_workouts(db, user.id, first, upper_date, exercise_ids=replayed):", "            if workout_id and not exercise_id:\n                replayed = set(sorted(replayed)[1:])\n            for workout in replay_workouts(db, user.id, first, upper_date, exercise_ids=replayed):"),
    "workout delete drops one exercise": (T, "    exercise_ids = exercise_ids_in(workout)\n", "    exercise_ids = set(sorted(exercise_ids_in(workout))[1:])\n"),
}
for name, (path, old, new) in MUTANTS.items():
    text = path.read_text()
    assert text.count(old) == 1, (name, text.count(old))
    try:
        path.write_text(text.replace(old, new))
        run = subprocess.run([str(ROOT / ".venv/bin/python"), "-m", "pytest", "backend/tests/test_scoped_records.py", "-q", "-p", "no:randomly"], cwd=ROOT, capture_output=True, text=True)
    finally:
        path.write_text(text)
    failed = [line.split("::")[1].split(" - ")[0] for line in run.stdout.splitlines() if line.startswith("FAILED")]
    notes = [line.strip("E ").strip() for line in run.stdout.splitlines() if "Seed " in line and line.startswith("E")]
    print(f"{name}: {'CAUGHT' if failed else 'MISSED'} by {failed} {notes}", flush=True)

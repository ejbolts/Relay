"""Removes each lock in turn from a copy of the worktree and runs the forced-order tests."""
import re, shutil, subprocess, pathlib
src = pathlib.Path("/home/user/wt/narrow-records"); dst = pathlib.Path("/tmp/relay-review/build-narrow-records/two/copy")
shutil.rmtree(dst, ignore_errors=True); dst.mkdir()
shutil.copytree(src / "backend", dst / "backend", ignore=shutil.ignore_patterns("__pycache__"))
for f in ("pyproject.toml", "alembic.ini"):
    if (src / f).exists(): shutil.copy(src / f, dst / f)
(dst / "frontend").mkdir(); shutil.copy(src / "frontend/release.json", dst / "frontend/")
path = dst / "backend/app/tracker.py"; whole = path.read_text()
def without(function):
    at = whole.index(f"def {function}("); line = whole.index("lock_before_reading(db)", at)
    assert whole.count("\ndef ", at + 1, line) == 0, function
    return whole[:line] + "pass" + whole[line + len("lock_before_reading(db)"):]
mutants = {"none": whole}
for f in ("merge_saved_machine_photos", "delete_machine_photo", "create_cardio_session", "update_cardio_metrics", "delete_workout"): mutants[f] = without(f)
assert whole.count("replaced = set(db.scalars(stored))") == 1
mutants["replace_workout"] = whole.replace("replaced = set(db.scalars(stored))", "replaced = exercise_ids_in(workout)")
for name, text in mutants.items():
    path.write_text(text)
    out = subprocess.run([str(src / ".venv/bin/python"), "-m", "pytest", "backend/tests/test_scoped_records.py", "-k", "another_device", "-p", "no:cacheprovider"], cwd=dst, capture_output=True, text=True)
    print(name, "exit", out.returncode, *re.findall(r"^FAILED .*?::(.*)$|^(\d+ passed.*|\d+ failed.*)$", out.stdout, re.M), flush=True)
shutil.rmtree(dst)

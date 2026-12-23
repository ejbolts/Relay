"""How surely is a workout delete that forgets one exercise noticed? Which one it forgets is random, so run it repeatedly."""
import subprocess, sys
from pathlib import Path
ROOT = Path("/home/user/wt/narrow-records"); T = ROOT / "backend/app/tracker.py"
old = "    exercise_ids = exercise_ids_in(workout)\n"; text = T.read_text(); assert text.count(old) == 1
def run(): return subprocess.run([str(ROOT / ".venv/bin/python"), "-m", "pytest", "backend/tests/test_scoped_records.py", "-q", "-k", "random"], cwd=ROOT, capture_output=True, text=True)
print("unbroken:", "passes" if run().returncode == 0 else "FAILS", flush=True)
try:
    T.write_text(text.replace(old, "    exercise_ids = set(sorted(exercise_ids_in(workout))[1:])\n"))
    for n in range(int(sys.argv[1])):
        out = run().stdout
        print(n, [l.strip("E ") for l in out.splitlines() if l.startswith("E") and "Seed " in l] or "MISSED", flush=True)
finally: T.write_text(text)

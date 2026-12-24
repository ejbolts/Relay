"""A merge saved between the queries one read of the workouts makes. python list_race.py <checkout>"""
import sys, threading
src = open("race.py").read(); exec(src[:src.index("with TestClient(create_app()")])
from sqlalchemy import event
with TestClient(create_app(), raise_server_exceptions=False) as c, TestClient(create_app(), raise_server_exceptions=False) as d:
    for path in ("/api/workouts", "/api/workouts/snapshot", "/api/workouts/snapshot?compact=1"):
        uid = account(c, "u" + str(len(path))); d.cookies = c.cookies
        listed = c.get("/api/exercises").json(); ex = {e["name"]: e for e in listed}; R = ex["Running"]
        own = c.post("/api/exercises", json={"name": "My jog", "category": "cardio", "kind": "cardio", "muscle_group": "Cardio", "equipment": R["equipment"]}).json()["id"]
        cardio(c, own, "2026-01-05", 5)
        todo = [lambda: d.post(f"/api/exercises/{own}/merge", json={"target_exercise_id": R["id"]})]; got = []; seen = []
        def before(conn, cur, statement, *_):
            if "FROM workout_movements" in statement and "exercise_id" in statement: seen.append(1)
            if seen and todo and "FROM exercises" in statement:
                run = todo.pop(); t = threading.Thread(target=lambda: got.append(run().status_code)); t.start(); t.join()
        event.listen(engine, "before_cursor_execute", before)
        first = c.get(path); event.remove(engine, "before_cursor_execute", before); again = c.get(path)
        print(path, "merge", got, "read", first.status_code, first.headers.get("content-type"), first.text[:40], "| again", again.status_code)
shutil.rmtree(data, ignore_errors=True) if "shutil" in globals() else None

"""Random histories: whatever happens between two imports, no workout is doubled or left out unsaid.

Each session of the other app has a tag, which becomes its workout's name. So the test knows which
session every workout is, whatever exercise it is filed under by then.
"""

import json
import random
from collections import defaultdict
from datetime import date, timedelta

import pytest

from app.database import SessionLocal
from app.import_memory import PREFIX
from app.models import UserSetting

HEAD = "Date Lifted,Exercise,Weight (kg),Reps,Workout ID,Workout name\n"
OWN = ["Hammer strength thing", "My Row", "Odd raise"]
# Each name in the file, and the exercise it is matched with when the member matches it by hand.
MATCHES = {
    OWN[0]: "Seated Machine Row",
    OWN[1]: "Lateral Raise",
    OWN[2]: "Face Pull",
    "Leg Press": "Leg Extension",
    "Lat Pulldown": "Pull Up",
}


class History:
    def __init__(self, client, seed):
        self.client = client
        self.random = random.Random(seed)
        # What the other app has. The numbers are few, so different workouts often look the same.
        self.sessions = {}
        # What each import remembers: the workout every tag became.
        self.records = {}
        self.created = {}
        self.corrected = set()

    def call(self, method, path, **data):
        response = getattr(self.client, method)(f"/api{path}", **data)
        assert response.status_code < 300, response.text
        return response.json() if response.content else None

    def workouts(self):
        found = defaultdict(dict)
        for workout in self.call("get", "/workouts"):
            found[workout["name"]][workout["id"]] = workout
        return found

    def exercises(self):
        return {item["name"]: item for item in self.call("get", "/exercises")}

    def send(self, tags, path="", **data):
        rows = []
        for tag in tags:
            day, name, reps = self.sessions[tag]
            rows.append(f"{day},{name},40,{reps},{tag},{tag}\n")
        file = ("export.csv", (HEAD + "".join(rows)).encode(), "text/csv")
        return self.call("post", f"/workouts/import{path}", files={"file": file}, data=data)

    def bring_in(self):
        """Import a newer export: everything, or only what holds one exercise."""
        for _ in range(self.random.randrange(1, 4)):
            day = date(2026, 7, 1) + timedelta(days=self.random.randrange(6))
            session = (day, self.random.choice(list(MATCHES)), self.random.choice([8, 10]))
            if session not in self.sessions.values():
                self.sessions[f"S{len(self.sessions)}"] = session
        only = self.random.choice([None, None, *MATCHES])
        tags = [tag for tag, session in self.sessions.items() if only in (None, session[1])]
        if not tags:
            return
        choices = {}
        if self.random.random() < 0.3:
            name = self.sessions[self.random.choice(tags)][1]
            exercise = self.exercises()[MATCHES[name]]
            choices["exercise_mappings"] = json.dumps({name: exercise["id"]})

        before = self.workouts()
        known = {tag: item for record in self.records.values() for tag, item in record.items()}
        review = self.send(tags, "/preview", **choices)
        rows = {item["name"]: item for item in review["sessions"]}
        assert rows.keys() == set(tags)
        come_again = any("in again" in warning for warning in review["warnings"])
        for tag, row in rows.items():
            if tag in known:
                assert row["duplicate"], f"{tag} is doubled"
                assert row["deleted"] == (known[tag] not in before[tag]), tag
            elif before[tag].keys() - self.corrected:
                # An import from before this was remembered leaves doubt about the exercise.
                assert row["duplicate"] or row["similar"], f"{tag} is doubled without a word"
            elif before[tag]:
                assert row["similar"] or come_again, f"{tag} is doubled without a word"
            else:
                assert not row["duplicate"], f"{tag} is left out"

        # The member looks at those that seem familiar, and leaves them out if they are in Relay.
        familiar = [tag for tag, row in rows.items() if row["similar"]]
        if familiar and all(before[tag] for tag in familiar):
            choices["leave_out_similar"] = "true"
            for tag in familiar:
                rows[tag]["duplicate"] = True
        saved = self.send(tags, **choices)
        added = [tag for tag, row in rows.items() if not row["duplicate"]]
        assert (saved["workouts_created"], saved["workouts_skipped"]) == (
            len(added),
            len(tags) - len(added),
        )
        after = self.workouts()
        for tag in tags:
            assert len(after[tag]) == len(before[tag]) + (tag in added), tag
        if saved["batch_id"]:
            new = {tag: next(iter(after[tag].keys() - before[tag].keys())) for tag in added}
            self.created[saved["batch_id"]] = set(new.values())
            self.records[saved["batch_id"]] = new | {
                tag: next(iter(before[tag])) for tag in tags if tag not in known and tag not in new
            }

    def tidy(self):
        """Rename an exercise the imports made, or merge it into a new one."""
        own = [item for item in self.exercises().values() if item["is_custom"]]
        if not own:
            return
        exercise = self.random.choice(own)
        name = f"Tidy {self.random.randrange(10**6)}"
        if self.random.random() < 0.5:
            self.call("patch", f"/exercises/{exercise['id']}", json={"name": name})
            return
        body = {key: exercise[key] for key in ("category", "kind", "muscle_group", "equipment")}
        target = self.call("post", "/exercises", json={"name": name, **body})
        body = {"target_exercise_id": target["id"]}
        self.call("post", f"/exercises/{exercise['id']}/merge", json=body)

    def change(self):
        """Correct a workout, or delete it."""
        workouts = [item for tagged in self.workouts().values() for item in tagged.values()]
        if not workouts:
            return
        workout = self.random.choice(workouts)
        if self.random.random() < 0.5:
            self.call("delete", f"/workouts/{workout['id']}")
            return
        body = {key: workout[key] for key in ("name", "workout_date", "category")}
        exercise_id = workout["movements"][0]["exercise"]["id"]
        sets = [{"weight_kg": 40, "reps": self.random.randrange(20, 99), "completed": True}]
        body["movements"] = [{"exercise_id": exercise_id, "sets": sets}]
        body["base_revision"] = workout["revision"]
        self.call("put", f"/workouts/{workout['id']}", json=body)
        self.corrected.add(workout["id"])

    def undo(self):
        if not self.records:
            return
        batch = self.random.choice(list(self.records))
        self.call("delete", f"/workouts/import/batches/{batch}")
        gone = self.created.pop(batch)
        del self.records[batch]
        for record in self.records.values():
            for tag in [tag for tag, workout_id in record.items() if workout_id in gone]:
                del record[tag]

    def forget(self):
        """Every import so far becomes one from before sessions were remembered."""
        with SessionLocal() as db:
            db.query(UserSetting).filter(UserSetting.key.startswith(PREFIX)).delete()
            db.commit()
        for record in self.records.values():
            record.clear()


@pytest.mark.parametrize("seed", range(6))
def test_no_workout_is_doubled_or_left_out_without_a_word(client, seed):
    history = History(client, seed)
    steps = [history.tidy, history.tidy, history.change, history.change, history.undo]
    if seed % 2:
        steps.append(history.forget)
    for _ in range(5):
        history.bring_in()
        for step in history.random.sample(steps, 2):
            step()
    history.bring_in()

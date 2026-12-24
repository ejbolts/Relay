"""Generated histories: a merge joins what one entry can hold, and no set, total, record, border
or badge changes by it.

One account's merge is left as releases before 1.5.0 left it, with both entries in each workout.
The other's joins them, and its last workouts are still open while the exercises are merged.
Both accounts then edit every workout and start a new release. The history stays the same at
every step, and both accounts end with the same workouts.
"""

import random
from datetime import date, timedelta

import pytest
from test_exercise_merge import custom, merge, official
from test_repeated_exercises import (
    as_the_app_sends_it,
    cardio,
    new_release,
    read,
    type_on_sessions,
    workout,
)
from test_tracker import upload_machine_photo

from app import exercise_merge
from app.database import SessionLocal
from app.models import CardioSession

WORKOUTS, STILL_OPEN = 9, 3
SET = ("weight_kg", "reps", "duration_seconds", "distance_km", "incline_percent", "completed")
SESSION = (
    "session_date",
    "duration_minutes",
    "distance_km",
    "calories_kcal",
    "average_heart_rate_bpm",
    "average_power_watts",
    "average_mets",
    "effective_elevation_gain_m",
    "average_speed_kph",
    "incline_percent",
    "zone",
)
STRENGTH = ("Barbell Bench Press", "My cable press")
CARDIO = ("Walking", "Hill walk")
OTHERS = ("Overhead Press", "Lat Pulldown")
# The exercises of a workout that are in one superset, by the key an app sends.
SUPERSETS = (
    {},
    {STRENGTH[0]: "a", STRENGTH[1]: "a"},
    {STRENGTH[1]: "a", OTHERS[0]: "a"},
    {STRENGTH[0]: "a", STRENGTH[1]: "a", OTHERS[0]: "a"},
    {STRENGTH[0]: "a", OTHERS[0]: "a", STRENGTH[1]: "b", OTHERS[1]: "b"},
)


def generated(chance, day):
    """One workout by exercise name, and what is typed on its cardio sessions afterwards."""
    supersets = chance.choice(SUPERSETS)
    entries = []
    for name in (*STRENGTH, *OTHERS):
        seat = chance.choice((None, "3", "5"))
        rows = [
            {
                "weight_kg": chance.choice((20, 40, 60, 80, 100)),
                "reps": chance.randint(1, 12),
                "completed": not number or chance.random() < 0.9,
            }
            for number in range(chance.randint(1, 4))
        ]
        entry = {
            "sets": rows,
            "notes": chance.choice((None, "Slow", f"{name} " + "x" * chance.randint(100, 700))),
            "machine_settings": [{"name": "Seat", "value": seat}] if seat else [],
            "superset_key": supersets.get(name),
            # The machine's name; log() puts its id here.
            "machine_photo_ids": [name] if name in STRENGTH and chance.random() < 0.6 else [],
        }
        entries.append((name, entry))
    hill = cardio(chance.randint(30, 90), chance.randint(4, 8), incline_percent=15)
    walk = cardio(
        chance.randint(30, 90), chance.randint(3, 6), incline_percent=chance.randint(0, 2)
    )
    if chance.random() < 0.3:
        walk[0]["calories_kcal"] = chance.randint(100, 400)
    entries += [(CARDIO[1], {"sets": hill}), (CARDIO[0], {"sets": walk})]
    chance.shuffle(entries)
    typed = [
        {}
        if chance.random() < 0.4 or "calories_kcal" in entry["sets"][0]
        else {
            "calories_kcal": chance.randint(100, 900),
            "average_heart_rate_bpm": chance.randint(90, 180),
            "average_mets": chance.randint(3, 12),
            "elevation_gain_m": chance.choice((None, 250)),
        }
        for name, entry in entries
        if name in CARDIO
    ]
    return entries, typed, (date.today() - timedelta(days=day // 3)).isoformat()


def history(app, saved):
    """Everything in the workouts, whether or not an exercise is in one of them twice."""
    merged = {STRENGTH[1]: STRENGTH[0], CARDIO[1]: CARDIO[0]}
    workouts = []
    for old in saved:
        exercises, supersets = {}, {}
        for movement in read(app, old)["movements"]:
            name = movement["exercise"]["name"]
            name = merged.get(name, name)
            lines, settings, rows = exercises.setdefault(name, (set(), set(), []))
            lines.update((movement["notes"] or "").splitlines())
            settings.update((item["name"], item["value"]) for item in movement["machine_settings"])
            machines = {photo["id"]: photo["caption"] for photo in movement["machine_photos"]}
            rows += [
                (*(item[key] for key in SET), machines.get(item["machine_photo_id"]))
                for item in movement["sets"]
            ]
            if movement["superset_group_id"]:
                supersets.setdefault(movement["superset_group_id"], set()).add(name)
        with SessionLocal() as db:
            sessions = sorted(
                db.query(CardioSession).filter_by(source_workout_id=old["id"]),
                key=lambda item: item.source_movement_index,
            )
            sessions = [[getattr(item, key) for key in SESSION] for item in sessions]
        partners = sorted(sorted(names) for names in supersets.values() if len(names) > 1)
        workouts.append((exercises, partners, sessions))
    return workouts


def standing(app):
    """Records, borders, badges and totals, without the ids they point at."""

    def plain(value):
        if isinstance(value, dict):
            return {
                key: plain(item)
                for key, item in value.items()
                # A calendar day lists an exercise once for every entry; its set count is compared.
                if not key.endswith(("id", "ids", "_at")) and key != "exercises"
            }
        return [plain(item) for item in value] if isinstance(value, list) else value

    result = {}
    for path in (
        "profile/borders",
        "profile/badges",
        "personal-records",
        "muscle-volume?start=2000-01-01",
        "calendar?start=2000-01-01",
        "training-time",
    ):
        response = app.get(f"/api/{path}")
        assert response.status_code == 200, response.text
        body = plain(response.json())
        result[path] = sorted(body, key=repr) if isinstance(body, list) else body
    return result


def log(app, exercises, machines, days):
    saved = []
    for entries, typed, day in days:
        movements = [
            (
                exercises[name],
                entry
                | {"machine_photo_ids": [machines[i] for i in entry.get("machine_photo_ids", [])]},
            )
            for name, entry in entries
        ]
        response = app.post("/api/workouts", json=workout(*movements, workout_date=day))
        assert response.status_code == 201, response.text
        saved.append(response.json())
        type_on_sessions(saved[-1], *typed)
    new_release()
    return saved


def after_a_merge(app, days, still_open):
    """The history before the merge, then history and standing after each step, and the names."""
    targets = [official(app, name) for name in (STRENGTH[0], CARDIO[0])]
    sources = [
        custom(app, STRENGTH[1]),
        custom(app, CARDIO[1], kind="cardio", category="cardio"),
    ]
    exercises = {item["name"]: item for item in (*targets, *sources)}
    exercises |= {name: official(app, name) for name in OTHERS}
    machines = {
        name: upload_machine_photo(app, exercises[name]["id"], name, color)["id"]
        for name, color in zip(STRENGTH, ("red", "blue"), strict=True)
    }
    saved = log(app, exercises, machines, days[: len(days) - still_open])
    before = history(app, saved)
    for source, target in zip(sources, targets, strict=True):
        response = merge(app, source, target)
        assert response.status_code == 200, response.text
    saved += log(app, exercises, machines, days[len(days) - still_open :])
    steps = [(history(app, saved), standing(app))]
    for old in saved:
        data = as_the_app_sends_it(read(app, old), name=old["name"])
        response = app.put(f"/api/workouts/{old['id']}", json=data)
        assert response.status_code == 200, response.text
    steps.append((history(app, saved), standing(app)))
    new_release()
    steps.append((history(app, saved), standing(app)))
    names = [[item["exercise"]["name"] for item in read(app, old)["movements"]] for old in saved]
    return before, steps, names


@pytest.mark.parametrize("seed", range(4))
def test_a_merge_changes_nothing_but_the_name(client, other_client, monkeypatch, seed):
    chance = random.Random(seed)
    days = [generated(chance, day) for day in reversed(range(WORKOUTS))]
    with monkeypatch.context() as earlier:
        earlier.setattr(exercise_merge, "workouts_with_both", lambda *_: [])
        before, steps, names = after_a_merge(client, days, still_open=0)
    part, other_steps, other_names = after_a_merge(other_client, days, STILL_OPEN)
    assert part == before[: WORKOUTS - STILL_OPEN]
    for changed, awards in (*steps, *other_steps):
        assert changed == before
        assert awards == steps[0][1]
    assert names == other_names
    assert {workout.count(CARDIO[0]) for workout in names} == {2}
    # Some were joined, and some have something one entry can't hold.
    assert {workout.count(STRENGTH[0]) for workout in names} == {1, 2}
